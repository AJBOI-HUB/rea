# AJBOI VPN — Architecture

## System overview

```
┌────────────────────┐        HTTPS (JSON)        ┌──────────────────────────┐
│  Android app       │ ─────────────────────────► │  Control plane (Fastify) │
│  com.ajboi.vpn     │ ◄───────────────────────── │  SQLite + dashboard      │
│                    │   directory / peer leases  └────────────┬─────────────┘
│  WireGuard userspace│                                        │ HTTPS + Bearer
│  (com.wireguard.   │                                        │ (agent channel)
│   android:tunnel)  │                             ┌──────────▼─────────────┐
└─────────┬──────────┘                             │  Exit node agent       │
          │  WireGuard UDP (ChaCha20-Poly1305)     │  (Node, on each server)│
          └──────────────────────────────────────► │  wg / boringtun        │
                                                   └──────────┬─────────────┘
                                                              │ NAT
                                                          Internet
```

Three independently deployable pieces:

| Component       | Language             | Runs on         | Responsibility                               |
| --------------- | -------------------- | --------------- | -------------------------------------------- |
| Android app     | Kotlin + Compose     | User device     | Tunnel lifecycle, UI, local key generation   |
| Control plane   | TypeScript (Fastify) | Operator host   | Directory, leases, admin API, dashboard      |
| Exit-node agent | JavaScript (Node)    | Each VPN server | Adds/removes WireGuard peers, reports health |

## Why the client owns its private key

The app generates an X25519 key pair on the device (`com.wireguard.crypto.KeyPair`) and sends
**only the public key** to the control plane. Consequences:

- The `POST /v1/peers` response has `privateKey: ""` — a deliberate, tested contract.
- A full database dump of the control plane cannot impersonate any user's tunnel.
- If the operator's infrastructure is seized, no client private keys exist to hand over.

## Peer lifecycle

1. App registers a random 256-bit device token (`POST /v1/devices`). Only SHA-256 is stored.
2. App asks for a peer (`POST /v1/peers`, Bearer token, WireGuard public key).
3. Control plane allocates the lowest free address in the server subnet, stores a 12-hour
   lease, and pushes the peer to the agent (`POST /peers`).
4. If the agent rejects or is unreachable, the lease is **rolled back** — the app never
   receives a config the server does not know about.
5. On disconnect the app releases the lease (`DELETE /v1/peers/:id`); the agent removes the
   peer; the address returns to the pool.
6. Expired leases are swept every 60 s and their addresses reclaimed.

## Connection verification (no fake "CONNECTED")

`AjboiVpnService` transitions:

```
Disconnected → Preparing → Handshaking → Connected
                     ↘ Failed / Reconnecting (backoff 2s→60s)
```

`Connected` requires **both**:

1. `GoBackend.getStatistics(tunnel)` reports a peer handshake less than 180 s old **and**
   non-zero traffic counters; otherwise the service throws away the tunnel after 25 s.
2. A public-IP echo request made _through the tunnel_ returns an address, compared with the
   pre-tunnel address. If the echo fails the UI shows "Connected — verifying exit IP", never
   a fabricated IP.

A 3 s monitor loop watches handshake freshness. A handshake older than 180 s triggers the
reconnect policy. Network handovers (Wi-Fi ↔ cellular) are detected via
`ConnectivityManager.NetworkCallback` and trigger a rebind when the user enables it.

## Data model (SQLite)

`servers`, `devices`, `peers`, `admins`, `admin_sessions`, `audit_log`, `rate_limits`.
Full DDL: [`../backend/src/db.ts`](../backend/src/db.ts).

Notable constraints:

- A partial unique index allows an address to be reused after a lease is released.
- `peers.device_id` / `peers.server_id` are foreign keys, so a peer cannot exist for a
  device that was never registered.
- `servers.status` is constrained to online/degraded/maintenance/offline.

## Traffic and capacity model

- Health: the agent reports `peerCount`, `rxBytes`, `txBytes` from `wg show <if> dump`.
  Servers with no health report for 3 minutes are marked offline automatically.
- Load = `peers_active / capacity`, capped at 100%.
- Best-server selection (client side, unit tested) scores latency + 3×load + capacity pressure
  and never selects maintenance/offline/full servers.

## Failure behaviour

| Failure                     | Behaviour                                                                        |
| --------------------------- | -------------------------------------------------------------------------------- |
| Control plane down          | Directory falls back to last good state; connect fails with an explicit error    |
| Agent down                  | Peer issuance returns 502 and the lease is rolled back                           |
| Exit node dies mid-session  | Handshake goes stale → reconnect with backoff → new peer on the next best server |
| User revokes VPN permission | `onRevoke` tears the tunnel down and releases the peer                           |
| Device revoked by operator  | Peer requests return 403; existing peers are revoked                             |

## Deliberate non-goals

No account system, no analytics SDK, no per-connection logs, no ad SDK, no "unlimited
bandwidth" marketing. Capacity is a real, configurable number per server.
