/**
 * Peer (client) provisioning.
 *
 * Flow:
 *  1. The app generates its WireGuard key pair locally. Only the PUBLIC key is sent here.
 *  2. We allocate the next free address in the server's subnet and persist an expiring lease.
 *  3. We push the public key to the server's agent over the agent channel (HTTPS + token).
 *  4. The API returns interface parameters (address, DNS, MTU, peer public key, endpoint).
 *
 * The private key is never transmitted to, requested by, or stored on the control plane.
 */
import { type Db, newId, newToken, newWireGuardKey, sha256 } from "../db.ts";
import type { ServerRow } from "./servers.ts";
import { audit } from "./servers.ts";
import { hit } from "./ratelimit.ts";

export const LEASE_SECONDS = 12 * 60 * 60; // 12h soft lease; renewed on reconnect
export const MAX_PEERS_PER_DEVICE = 3;

export interface PeerRow {
  config_id: string;
  server_id: string;
  device_id: string | null;
  public_key: string;
  assigned_address: string;
  assigned_v6: string | null;
  preshared_key: string | null;
  issued_at: number;
  expires_at: number;
  released_at: string | null;
  revoked_at: string | null;
  rx_bytes: number;
  tx_bytes: number;
}

export class PeerError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "PeerError";
    this.status = status;
    this.code = code;
  }
}

export function subnetBase(subnet: string): [number, number, number] {
  const [base] = subnet.split("/");
  const [a, b, c] = base.split(".").map(Number);
  return [a, b, c];
}

/**
 * Pick the lowest address in 10.x.y.2 … 10.x.y.254 that is not currently leased.
 * .1 is reserved for the server/DNS resolver.
 */
export function allocateAddress(db: Db, server: ServerRow): string {
  const [a, b, c] = subnetBase(server.subnet);
  const used = new Set(
    (
      db
        .prepare(
          `SELECT assigned_address FROM peers
           WHERE server_id = ? AND released_at IS NULL AND revoked_at IS NULL`,
        )
        .all(server.id) as { assigned_address: string }[]
    ).map((r) => r.assigned_address),
  );
  for (let host = 2; host <= 254; host++) {
    const candidate = `${a}.${b}.${c}.${host}`;
    if (!used.has(candidate)) return candidate;
  }
  throw new PeerError("server subnet exhausted", 503, "subnet_exhausted");
}

/**
 * IPv6 address inside the server's ULA (/48 fd00::/8 space), derived deterministically from the
 * IPv4 assignment so an operator can always map a live tunnel back to its peer:
 *   10.66.0.2  ->  fd00:0a42:0000::2/128
 * The /128 means the tunnel routes exactly this address on the v6 side; ::/0 in AllowedIPs
 * sends everything else (including IPv6) through the peer, so nothing falls back to native v6.
 */
export function derivedV6(server: ServerRow, v4: string): string | null {
  if (!server.ipv6_enabled) return null;
  const [a, b, c, host] = v4.split(".").map(Number);
  // 10.66.0.x -> second hextet 0x0a42 (from 10 and 66), third hextet 0x0000 (from 0)
  const second = ((a & 0xff) << 8) | (b & 0xff);
  const third = c & 0xff;
  const hex = (n: number, width = 4) => n.toString(16).padStart(width, "0");
  return `fd00:${hex(second)}:${hex(third)}::${host.toString(16)}/128`;
}

export interface IssuePeerInput {
  server: ServerRow;
  deviceId: string;
  publicKey: string;
  now?: number;
}

export interface IssuedPeer {
  configId: string;
  address: string;
  addressV6: string | null;
  presharedKey: string | null;
  issuedAt: number;
  expiresAt: number;
}

export function issuePeer(db: Db, input: IssuePeerInput): IssuedPeer {
  const { server, deviceId, publicKey } = input;
  const now = input.now ?? Math.floor(Date.now() / 1000);

  const device = db
    .prepare("SELECT id, revoked_at FROM devices WHERE id = ?")
    .get(deviceId) as unknown as
    | { id: string; revoked_at: string | null }
    | undefined;
  if (!device)
    throw new PeerError("unknown device", 401, "device_not_registered");
  if (device.revoked_at)
    throw new PeerError("device revoked", 403, "device_revoked");

  if (server.revoked_at)
    throw new PeerError("server revoked", 410, "server_revoked");
  if (server.status === "maintenance")
    throw new PeerError("server in maintenance", 409, "server_maintenance");

  // Reuse an existing live lease for the same key (idempotent reconnect).
  const existing = db
    .prepare(
      `SELECT * FROM peers WHERE server_id = ? AND public_key = ? AND released_at IS NULL AND revoked_at IS NULL`,
    )
    .get(server.id, publicKey) as unknown as PeerRow | undefined;
  if (existing) {
    if (existing.expires_at > now) {
      return {
        configId: existing.config_id,
        address: existing.assigned_address,
        addressV6: existing.assigned_v6,
        presharedKey: existing.preshared_key,
        issuedAt: existing.issued_at,
        expiresAt: existing.expires_at,
      };
    }
    releasePeer(db, existing.config_id, "expired");
  }

  const liveForDevice = db
    .prepare(
      `SELECT COUNT(*) AS n FROM peers WHERE device_id = ? AND released_at IS NULL AND revoked_at IS NULL AND expires_at > ?`,
    )
    .get(deviceId, now) as { n: number };
  if (liveForDevice.n >= MAX_PEERS_PER_DEVICE) {
    throw new PeerError(
      "too many active peers for this device",
      429,
      "peer_limit",
    );
  }

  const active = db
    .prepare(
      `SELECT COUNT(*) AS n FROM peers WHERE server_id = ? AND released_at IS NULL AND revoked_at IS NULL AND expires_at > ?`,
    )
    .get(server.id, now) as { n: number };
  if (active.n >= server.capacity) {
    throw new PeerError("server at capacity", 503, "server_full");
  }

  const address = allocateAddress(db, server);
  const configId = newId("cfg", 12);

  // 32-byte preshared key in canonical WireGuard base64 — defence in depth against a future
  // quantum attacker who records traffic today. Returned to the device; the agent gets it too.
  const presharedKey = newWireGuardKey();
  const v6 = derivedV6(server, address);

  db.prepare(
    `INSERT INTO peers (config_id, server_id, device_id, public_key, assigned_address, assigned_v6,
       preshared_key, issued_at, expires_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
  ).run(
    configId,
    server.id,
    deviceId,
    publicKey,
    address,
    v6,
    presharedKey,
    now,
    now + LEASE_SECONDS,
  );

  audit(
    db,
    `device:${deviceId}`,
    "peer.issue",
    configId,
    `${server.id} ${address}`,
  );

  return {
    configId,
    address,
    addressV6: v6,
    presharedKey,
    issuedAt: now,
    expiresAt: now + LEASE_SECONDS,
  };
}

export function releasePeer(
  db: Db,
  configId: string,
  reason = "released",
): boolean {
  const res = db
    .prepare(
      `UPDATE peers SET released_at = datetime('now')
       WHERE config_id = ? AND released_at IS NULL AND revoked_at IS NULL`,
    )
    .run(configId);
  if (Number(res.changes) > 0) {
    audit(db, "system", "peer.release", configId, reason);
    return true;
  }
  return false;
}

export function getPeer(db: Db, configId: string): PeerRow | undefined {
  return db
    .prepare("SELECT * FROM peers WHERE config_id = ?")
    .get(configId) as unknown as PeerRow | undefined;
}

export function activePeers(db: Db, serverId: string): PeerRow[] {
  return db
    .prepare(
      `SELECT * FROM peers WHERE server_id = ? AND released_at IS NULL AND revoked_at IS NULL AND expires_at > ?`,
    )
    .all(serverId, Math.floor(Date.now() / 1000)) as unknown as PeerRow[];
}

/** Expire leases and reclaim addresses. Called on a timer and before allocation. */
export function expireLeases(
  db: Db,
  now = Math.floor(Date.now() / 1000),
): number {
  const res = db
    .prepare(
      `UPDATE peers SET released_at = datetime('now') WHERE released_at IS NULL AND revoked_at IS NULL AND expires_at <= ?`,
    )
    .run(now);
  return Number(res.changes);
}

export function peerRateLimit(db: Db, deviceId: string, ip: string) {
  const byDevice = hit(db, `peer:dev:${deviceId}`, 12, 60);
  if (!byDevice.allowed) return byDevice;
  return hit(db, `peer:ip:${ip}`, 60, 60);
}

/** Cheap WireGuard public-key sanity check (32 bytes, base64 with a valid final char). */
export function isWireGuardKey(value: string): boolean {
  return /^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$/.test(value);
}

export function hashToken(token: string): string {
  return sha256(token);
}
