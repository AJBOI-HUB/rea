/**
 * Exit-server registry.
 *
 * The control plane is the single source of truth for which servers exist. It never invents
 * one: a server becomes visible to clients only after an operator registers it with its real
 * hostname, real WireGuard public key and reachable agent URL.
 */
import { type Db, newId, newToken, sha256 } from "../db.ts";
import { hit } from "./ratelimit.ts";

export type ServerStatus = "online" | "degraded" | "maintenance" | "offline";

export interface ServerRow {
  id: string;
  name: string;
  country: string;
  country_code: string;
  city: string;
  hostname: string;
  port: number;
  public_key: string;
  subnet: string;
  dns: string;
  mtu: number;
  capacity: number;
  agent_url: string;
  agent_token_hash: string;
  backend: string;
  status: ServerStatus;
  load_percent: number;
  peers_active: number;
  rx_bytes: number;
  tx_bytes: number;
  ipv6_enabled: number;
  last_health_at: string | null;
  created_at: string;
  updated_at: string;
  revoked_at: string | null;
}

export interface PublicServer {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  city: string;
  hostname: string;
  port: number;
  publicKey: string;
  subnet: string;
  status: ServerStatus;
  loadPercent: number;
  capacity: number;
  peersActive: number;
  ipv6Enabled: boolean;
  dns: string[];
  mtu: number;
  lastHealthAt: string | null;
}

export interface RegisterServerInput {
  /** Optional stable id (srv_<slug>). Generated when omitted. */
  id?: string;
  name: string;
  country: string;
  countryCode: string;
  city: string;
  hostname: string;
  port?: number;
  publicKey: string;
  subnet: string;
  dns?: string;
  mtu?: number;
  capacity?: number;
  agentUrl: string;
  ipv6Enabled?: boolean;
}

const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const HOSTNAME_RE =
  /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const SUBNET_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.0\/(8|16|24)$/;
const BASE64_KEY_RE = /^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$/;

export class ValidationError extends Error {}

export function validateServerInput(input: RegisterServerInput): void {
  if (!input.name || input.name.length > 64)
    throw new ValidationError("name is required (max 64 chars)");
  if (!input.country || input.country.length > 56)
    throw new ValidationError("country is required");
  if (!/^[A-Z]{2}$/.test(input.countryCode))
    throw new ValidationError("countryCode must be ISO 3166-1 alpha-2");
  if (!input.city || input.city.length > 64)
    throw new ValidationError("city is required");
  // Clients dial this host directly; an IP literal would rot the moment the server moves and
  // makes the published directory a liability. Require a DNS name.
  if (isIpLiteral(input.hostname))
    throw new ValidationError("hostname must be a DNS name, not an IP literal");
  if (!HOSTNAME_RE.test(input.hostname))
    throw new ValidationError("hostname is not a valid DNS name");
  const port = input.port ?? 51820;
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new ValidationError("port out of range");
  if (!BASE64_KEY_RE.test(input.publicKey))
    throw new ValidationError("publicKey must be a WireGuard base64 key");
  if (!SUBNET_RE.test(input.subnet))
    throw new ValidationError("subnet must be an IPv4 /8, /16 or /24 network");
  const dns = input.dns ?? "10.66.0.1";
  if (!dns.split(",").every((d) => /^\d{1,3}(\.\d{1,3}){3}$/.test(d.trim()))) {
    throw new ValidationError(
      "dns must be a comma-separated list of IPv4 resolvers",
    );
  }
  let agent: URL;
  try {
    agent = new URL(input.agentUrl);
  } catch {
    throw new ValidationError("agentUrl must be an absolute URL");
  }
  if (!["https:", "http:"].includes(agent.protocol))
    throw new ValidationError("agentUrl must be http(s)");
  if (agent.protocol === "http:" && !isPrivateHost(agent.hostname)) {
    throw new ValidationError(
      "agentUrl must use https:// unless it targets a private network address",
    );
  }
  if (!Number.isInteger(input.capacity ?? 250) || (input.capacity ?? 250) < 1) {
    throw new ValidationError("capacity must be a positive integer");
  }
}

export function isIpLiteral(host: string): boolean {
  const m = IPV4_RE.exec(host);
  if (m) return m.slice(1).every((octet) => Number(octet) <= 255);
  return host.includes(":");
}

export function isPrivateHost(host: string): boolean {
  return (
    host === "localhost" ||
    host === "::1" ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  );
}

const ID_RE = /^srv_[a-z0-9][a-z0-9_-]{1,40}$/;

export function registerServer(
  db: Db,
  input: RegisterServerInput,
  actor: string,
) {
  validateServerInput(input);
  const id = input.id ?? newId("srv", 8);
  if (!ID_RE.test(id))
    throw new ValidationError("id must look like srv_<slug>");
  if (getServer(db, id))
    throw new ValidationError(`server id ${id} already exists`);
  const agentToken = newToken(32);
  db.prepare(
    `INSERT INTO servers (id, name, country, country_code, city, hostname, port, public_key, subnet,
       dns, mtu, capacity, agent_url, agent_token_hash, ipv6_enabled, status)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'offline')`,
  ).run(
    id,
    input.name,
    input.country,
    input.countryCode,
    input.city,
    input.hostname.toLowerCase(),
    input.port ?? 51820,
    input.publicKey,
    input.subnet,
    input.dns ?? "10.66.0.1",
    input.mtu ?? 1380,
    input.capacity ?? 250,
    input.agentUrl.replace(/\/$/, ""),
    sha256(agentToken),
    input.ipv6Enabled ? 1 : 0,
  );
  audit(
    db,
    actor,
    "server.register",
    id,
    `${input.hostname}:${input.port ?? 51820}`,
  );
  // The plaintext agent token is returned exactly once.
  return { server: getServer(db, id)!, agentToken };
}

export function getServer(db: Db, id: string): ServerRow | undefined {
  return db.prepare("SELECT * FROM servers WHERE id = ?").get(id) as unknown as
    | ServerRow
    | undefined;
}

export function listServers(db: Db, includeRevoked = false): ServerRow[] {
  const sql = includeRevoked
    ? "SELECT * FROM servers ORDER BY country, city, name"
    : "SELECT * FROM servers WHERE revoked_at IS NULL ORDER BY country, city, name";
  return db.prepare(sql).all() as unknown as ServerRow[];
}

/** Only these servers are published to clients. */
export function listPublicServers(db: Db): PublicServer[] {
  return listServers(db)
    .filter((s) => s.status !== "offline")
    .map(toPublic);
}

export function toPublic(s: ServerRow): PublicServer {
  return {
    id: s.id,
    name: s.name,
    country: s.country,
    countryCode: s.country_code,
    city: s.city,
    hostname: s.hostname,
    port: s.port,
    publicKey: s.public_key,
    subnet: s.subnet,
    status: s.status,
    loadPercent:
      s.capacity > 0
        ? Math.min(100, Math.round((s.peers_active / s.capacity) * 100))
        : 0,
    capacity: s.capacity,
    peersActive: s.peers_active,
    ipv6Enabled: s.ipv6_enabled === 1,
    dns: s.dns.split(",").map((d) => d.trim()),
    mtu: s.mtu,
    lastHealthAt: s.last_health_at,
  };
}

export function setStatus(
  db: Db,
  id: string,
  status: ServerStatus,
  actor: string,
): void {
  const server = getServer(db, id);
  if (!server) throw new ValidationError("server not found");
  db.prepare(
    `UPDATE servers SET status = ?, updated_at = datetime('now') WHERE id = ?`,
  ).run(status, id);
  audit(db, actor, "server.status", id, status);
}

export function revokeServer(db: Db, id: string, actor: string): number {
  const server = getServer(db, id);
  if (!server) throw new ValidationError("server not found");
  db.prepare(
    `UPDATE servers SET revoked_at = datetime('now'), status = 'offline', updated_at = datetime('now') WHERE id = ?`,
  ).run(id);
  const res = db
    .prepare(
      `UPDATE peers SET revoked_at = datetime('now') WHERE server_id = ? AND released_at IS NULL AND revoked_at IS NULL`,
    )
    .run(id);
  audit(db, actor, "server.revoke", id, `revoked ${res.changes} peers`);
  return Number(res.changes);
}

export function updateCapacity(
  db: Db,
  id: string,
  capacity: number,
  actor: string,
): void {
  if (!Number.isInteger(capacity) || capacity < 1)
    throw new ValidationError("capacity must be a positive integer");
  db.prepare(
    `UPDATE servers SET capacity = ?, updated_at = datetime('now') WHERE id = ?`,
  ).run(capacity, id);
  audit(db, actor, "server.capacity", id, String(capacity));
}

export function recordHealth(
  db: Db,
  id: string,
  health: { peerCount: number; rxBytes: number; txBytes: number; up: boolean },
): void {
  const server = getServer(db, id);
  if (!server) return;
  const load =
    server.capacity > 0
      ? Math.min(100, Math.round((health.peerCount / server.capacity) * 100))
      : 0;
  let status: ServerStatus = server.status;
  if (server.status !== "maintenance") {
    status = !health.up ? "offline" : load >= 90 ? "degraded" : "online";
  }
  db.prepare(
    `UPDATE servers SET peers_active = ?, rx_bytes = ?, tx_bytes = ?, load_percent = ?,
       status = ?, last_health_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`,
  ).run(health.peerCount, health.rxBytes, health.txBytes, load, status, id);
}

export function markStaleServersOffline(
  db: Db,
  staleSeconds = 180,
  now = new Date(),
): number {
  const cutoff = new Date(now.getTime() - staleSeconds * 1000)
    .toISOString()
    .replace("T", " ")
    .slice(0, 19);
  const res = db
    .prepare(
      `UPDATE servers SET status = 'offline', updated_at = datetime('now')
       WHERE status IN ('online','degraded') AND (last_health_at IS NULL OR last_health_at < ?)`,
    )
    .run(cutoff);
  return Number(res.changes);
}

export function rateLimitServer(
  db: Db,
  key: string,
  limit = 120,
  windowSeconds = 60,
) {
  return hit(db, `srv:${key}`, limit, windowSeconds);
}

export function audit(
  db: Db,
  actor: string,
  action: string,
  target?: string,
  detail?: string,
): void {
  db.prepare(
    "INSERT INTO audit_log (actor, action, target, detail) VALUES (?,?,?,?)",
  ).run(actor, action, target ?? null, detail ?? null);
}
