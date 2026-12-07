# AJBOI VPN — Database schema

SQLite, initialised on boot by `backend/src/db.ts`. The DDL below is extracted verbatim from
that file, so this document cannot drift from the code.

## Design notes

- **No secrets in plaintext that do not have to be.** Agent tokens and device tokens are stored
  as SHA-256. Client WireGuard private keys are never stored anywhere (they stay on devices).
- **`peers` has a partial unique index** over `(server_id, assigned_address)` restricted to live
  rows, so an address is unique among active leases but reusable after release.
- **Foreign keys are enforced** (`PRAGMA foreign_keys = ON`): a peer cannot reference a device
  or server that does not exist. A failed FK insert surfaces to clients as an explicit
  `401 device_not_registered` rather than a 500.
- **`servers.status` is a CHECK constraint** limited to online/degraded/maintenance/offline.
- **`admins.role` is a CHECK constraint** limited to owner/operator/readonly.
- `audit_log` deliberately has no free-form payload column beyond a short `detail` string; it
  records administrative actions, never traffic.
- `rate_limits` is a fixed-window counter table so limits survive process restarts without an
  external Redis dependency.

## Migrations

`SCHEMA_VERSION` is recorded in `schema_meta`. The schema above is created with
`CREATE TABLE IF NOT EXISTS`, which is idempotent for a fresh database. For a schema change,
add a numbered migration step keyed on `schema_meta.version` rather than editing DDL in place.

## DDL

```sql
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
```
