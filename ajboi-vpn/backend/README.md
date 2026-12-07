# AJBOI VPN — control plane

Fastify + SQLite control plane for AJBOI VPN. It publishes the exit-server directory, issues
WireGuard peer leases, drives the exit-node agents, and serves the operator dashboard.

Full operator documentation: [`../docs/RUNBOOK.md`](../docs/RUNBOOK.md) and
[`../docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md).

## Run locally

```bash
npm install
cp .env.example .env            # optional for local dev; defaults are development-safe
npm run seed                    # optional: create an admin + a dev server row
npm start                       # http://localhost:8080/admin/
```

Requires Node.js 22.5+ (uses the built-in `node:sqlite`).

## Create an admin

```bash
AJBOI_BOOTSTRAP_EMAIL=ops@example.com \
AJBOI_BOOTSTRAP_PASSWORD="$(openssl rand -base64 24)" \
node --experimental-strip-types scripts/create-admin.ts
```

The password is never stored in plaintext (scrypt, N=2^15) and never printed by the server.
Store it in a password manager.

## Test

```bash
npm test          # 41 unit + integration tests (node:test)
npm run typecheck # tsc --noEmit
```

Integration coverage: directory publishing, device registration, peer issuance/rollback,
agent push, lease release, admin auth/CSRF/RBAC, audit log, secret-leak assertions.

## API summary

| Method   | Path                            | Auth                | Purpose                                |
| -------- | ------------------------------- | ------------------- | -------------------------------------- |
| GET      | `/v1/servers`                   | none                | Public directory (public keys only)    |
| POST     | `/v1/devices`                   | none (rate-limited) | Register a random device token         |
| POST     | `/v1/peers`                     | Bearer device token | Issue a peer lease                     |
| DELETE   | `/v1/peers/:configId`           | Bearer device token | Release a lease                        |
| GET      | `/v1/health`                    | none                | Liveness                               |
| POST     | `/admin/api/login`              | password            | Admin session (HttpOnly cookie + CSRF) |
| GET      | `/admin/api/overview`           | session             | Fleet counters                         |
| GET/POST | `/admin/api/servers`            | session (+CSRF)     | List / register servers                |
| POST     | `/admin/api/servers/:id/status` | operator            | online/degraded/maintenance/offline    |
| POST     | `/admin/api/servers/:id/probe`  | operator            | Pull health from the agent             |
| DELETE   | `/admin/api/servers/:id`        | owner               | Revoke server + its peers              |
| GET      | `/admin/api/devices`            | session             | Anonymous installs                     |
| DELETE   | `/admin/api/devices/:id`        | owner               | Revoke device + its peers              |
| GET      | `/admin/api/audit`              | session             | Last 300 audit entries                 |

## What this service will never do

- Return a WireGuard private key (client or server) over any endpoint.
- Store an agent token or device token in plaintext (SHA-256 only).
- Publish a server that an operator has not registered with a real public key.
