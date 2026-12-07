/**
 * AJBOI VPN control plane — database schema and access layer.
 *
 * Uses node:sqlite (synchronous, zero-dependency, ships with Node 22+). The DDL below is
 * plain SQLite, so the same file initialises a production database and the test database.
 *
 * Secrets policy:
 *  - `servers.agent_token_hash` stores only a SHA-256 hash of the server agent token.
 *  - `devices.token_hash` stores only a SHA-256 hash of the device bearer token.
 *  - WireGuard *private* keys are never stored here. The control plane holds each server's
 *    PUBLIC key plus its management API credentials, nothing else.
 */

import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";

export type Db = DatabaseSync;

export const SCHEMA_VERSION = 1;

const DDL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Exit servers registered by the operator. One row per WireGuard server.
CREATE TABLE IF NOT EXISTS servers (
  id                 TEXT PRIMARY KEY,
  name               TEXT NOT NULL,
  country            TEXT NOT NULL,
  country_code       TEXT NOT NULL,
  city               TEXT NOT NULL,
  hostname           TEXT NOT NULL,
  port               INTEGER NOT NULL DEFAULT 51820,
  public_key         TEXT NOT NULL,
  subnet             TEXT NOT NULL,
  dns                TEXT NOT NULL DEFAULT '10.66.0.1',
  mtu                INTEGER NOT NULL DEFAULT 1380,
  capacity           INTEGER NOT NULL DEFAULT 250,
  agent_url          TEXT NOT NULL DEFAULT '',
  agent_token_hash   TEXT NOT NULL,
  backend            TEXT NOT NULL DEFAULT 'wg',
  status             TEXT NOT NULL DEFAULT 'online'
                       CHECK (status IN ('online','degraded','maintenance','offline')),
  load_percent       INTEGER NOT NULL DEFAULT 0,
  peers_active       INTEGER NOT NULL DEFAULT 0,
  rx_bytes           INTEGER NOT NULL DEFAULT 0,
  tx_bytes           INTEGER NOT NULL DEFAULT 0,
  ipv6_enabled       INTEGER NOT NULL DEFAULT 0,
  last_health_at     TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT NOT NULL DEFAULT (datetime('now')),
  revoked_at         TEXT
);
CREATE INDEX IF NOT EXISTS idx_servers_status ON servers(status);

-- Anonymous installs. No account, no email, no hardware identifier.
CREATE TABLE IF NOT EXISTS devices (
  id            TEXT PRIMARY KEY,
  token_hash    TEXT NOT NULL UNIQUE,
  platform      TEXT NOT NULL DEFAULT 'android',
  app_version   TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at  TEXT NOT NULL DEFAULT (datetime('now')),
  revoked_at    TEXT
);

-- Issued WireGuard peers. config_id is what the client uses to release the lease.
CREATE TABLE IF NOT EXISTS peers (
  config_id        TEXT PRIMARY KEY,
  server_id        TEXT NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  device_id        TEXT REFERENCES devices(id) ON DELETE CASCADE,
  public_key       TEXT NOT NULL,
  assigned_address TEXT NOT NULL,
  assigned_v6      TEXT,
  preshared_key    TEXT,
  issued_at        INTEGER NOT NULL,
  expires_at       INTEGER NOT NULL,
  released_at      TEXT,
  revoked_at       TEXT,
  rx_bytes         INTEGER NOT NULL DEFAULT 0,
  tx_bytes         INTEGER NOT NULL DEFAULT 0
);
-- Only LIVE leases must hold a unique address. Released/revoked rows are history and must
-- not block an address from being handed out again.
CREATE UNIQUE INDEX IF NOT EXISTS idx_peers_live_address
  ON peers(server_id, assigned_address)
  WHERE released_at IS NULL AND revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_peers_active ON peers(server_id, released_at, revoked_at);
CREATE INDEX IF NOT EXISTS idx_peers_device ON peers(device_id);

-- Admin accounts for the dashboard (local operator auth, not device auth).
CREATE TABLE IF NOT EXISTS admins (
  id             TEXT PRIMARY KEY,
  email          TEXT NOT NULL UNIQUE,
  password_hash  TEXT NOT NULL,
  role           TEXT NOT NULL DEFAULT 'operator'
                   CHECK (role IN ('owner','operator','readonly')),
  totp_secret    TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at  TEXT,
  disabled_at    TEXT
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id          TEXT PRIMARY KEY,
  admin_id    TEXT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  csrf_token  TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at  TEXT NOT NULL,
  ip          TEXT,
  user_agent  TEXT
);

-- Operational audit trail. Never contains traffic, keys or device identifiers beyond ids.
CREATE TABLE IF NOT EXISTS audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  at         TEXT NOT NULL DEFAULT (datetime('now')),
  actor      TEXT NOT NULL,
  action     TEXT NOT NULL,
  target     TEXT,
  detail     TEXT
);
CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log(at DESC);

-- Simple fixed-window rate limiting that survives restarts.
CREATE TABLE IF NOT EXISTS rate_limits (
  key         TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count       INTEGER NOT NULL
);
`;

export function openDatabase(path = ":memory:"): Db {
  const db = new DatabaseSync(path);
  db.exec(DDL);
  db.prepare(
    `INSERT INTO schema_meta (key, value) VALUES ('version', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(String(SCHEMA_VERSION));
  return db;
}

export function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/** Constant-time comparison of a presented secret against a stored hash. */
export function secretMatches(presented: string, storedHash: string): boolean {
  const a = Buffer.from(sha256(presented), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function newId(prefix: string, bytes = 12): string {
  return `${prefix}_${randomBytes(bytes).toString("base64url")}`;
}

export function newToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/**
 * A 32-byte secret in WireGuard's wire format: canonical base64 with '=' padding.
 * WireGuard rejects base64url keys ("-" / "_" alphabet, missing padding), so preshared keys
 * must use this, not `newToken`.
 */
export function newWireGuardKey(): string {
  return randomBytes(32).toString("base64");
}
