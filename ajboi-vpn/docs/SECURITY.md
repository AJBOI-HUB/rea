# AJBOI VPN — Security Model

## Threat model

| Adversary                                    | Protected?          | Notes                                                                         |
| -------------------------------------------- | ------------------- | ----------------------------------------------------------------------------- |
| Passive network observer (ISP, Wi-Fi)        | **Yes**             | WireGuard: ChaCha20-Poly1305, Curve25519, optional 32-byte PSK                |
| Destination website                          | **Yes** (IP hidden) | It sees the exit node's IP, not yours                                         |
| Malicious exit-node operator reading traffic | **No**              | Any VPN operator can see metadata; destinations are not logged by AJBOI       |
| Someone who steals the control-plane DB      | **Partially**       | No client private keys, no plaintext tokens; device↔server mapping is visible |
| Someone who steals the exit server disk      | **Partially**       | Server private key is on disk (mode 600); compromise requires host access     |
| Account correlation / browser fingerprint    | **No**              | A VPN is not anonymity; see the privacy policy                                |

## Cryptography and key handling

| Material                     | Where it lives                                            | Protection                                                                                                                                                 |
| ---------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Client WireGuard private key | Device only, memory + `noBackupFilesDir`                  | AES-256-GCM under a non-exportable Android Keystore key (`data/DeviceKeyBox.kt`, TEE/StrongBox); the alias is reused so the framework supplies a random IV |
| Client public key            | Control plane DB, exit node                               | Public by design                                                                                                                                           |
| Preshared key (per peer)     | Device + control plane + exit node                        | Canonical WireGuard base64, 32 random bytes                                                                                                                |
| Server WireGuard private key | Exit node `/etc/ajboi/server_private.key`                 | mode 600, never leaves the host, never in an API                                                                                                           |
| Agent token                  | SHA-256 in DB; plaintext on exit node + control-plane env | Bearer over TLS; returned once at registration                                                                                                             |
| Device token                 | SHA-256 in DB; plaintext only on device                   | Random 256-bit, keystore-sealed                                                                                                                            |
| Admin password               | scrypt (N=2^15, r=8, p=1), per-user salt                  | Never logged, never returned                                                                                                                               |
| Admin session                | SHA-256 of a 256-bit token                                | HttpOnly, SameSite=Strict, Secure in production; CSRF token required on writes                                                                             |

### What is provably absent from logs and APIs

Automated tests assert that:

- `GET /v1/servers` contains no `agentToken`, `agent_token`, `private`, `password`.
- `POST /v1/peers` returns `privateKey: ""`.
- The admin server list never re-returns an agent token.
- `WireGuardProfile.toString()` omits the private key and PSK (unit test).
- The heartbeat/diagnostics screens carry no key material.
- The Fastify logger redacts `authorization`, `cookie`, `set-cookie`.

## Transport

- All control-plane traffic is HTTPS in production (the app refuses a non-`https://` base URL
  at construction time and again per request).
- Agent traffic is HTTPS with a real certificate when the control plane is remote; plaintext
  is only permitted to private/loopback addresses (validated at registration).
- HSTS is emitted in production; CSP, `X-Frame-Options: DENY`, `nosniff`,
  `Referrer-Policy: no-referrer` are emitted always.

## Abuse prevention

- Fixed-window rate limits in SQLite: directory 120/min/IP, device registration 10/min/IP,
  peer issuance 12/min/device + 60/min/IP, admin login 20 per 5 min/IP.
- Max 3 live peers per device; per-server capacity enforced before allocation.
- Server revocation cascades: every live peer on that server is revoked, and the server
  disappears from the directory.
- Operator can revoke an install by device id without learning anything about the user.

## Android platform specifics

- `VpnService` is `exported=false` with `BIND_VPN_SERVICE`; only the OS can bind it.
- Foreground service type `specialUse` (Android 14+) with an explicit subtype declaration.
- `allowBackup=false` and data-extraction rules exclude profiles and preferences from cloud
  backup and device transfer — a restored backup must not resurrect a stale peer identity.
- IPv6 handling is dual-stack only where the exit really is dual-stack. When a server has
  `ipv6_enabled` set, the control plane allocates the peer a `/128` ULA and returns
  `AllowedIPs = 0.0.0.0/0, ::/0`; v6 then goes through the tunnel instead of the carrier path.
  When it does not, the client routes `0.0.0.0/0` only and the Home screen says
  "IPv4-only tunnel" instead of claiming leak protection it does not have. The flag is derived
  from the issued profile (`VpnState.ipv6CarriedInTunnel`, unit-tested), never hardcoded, and
  the client does not invent `::/0` for a server that did not offer it.
- No `WRITE_EXTERNAL_STORAGE`, no contacts/location/SMS permissions. Permission list is
  limited to INTERNET, ACCESS_NETWORK_STATE, FOREGROUND_SERVICE(+SPECIAL_USE),
  POST_NOTIFICATIONS, RECEIVE_BOOT_COMPLETED.

## Known weaknesses (stated plainly)

1. The exit node can observe connection metadata (destination IP:port, volume, timing). This is
   inherent to being a VPN exit. AJBOI does not log it, but a compromised host could.
2. The control plane learns which device talks to which server and how much. It cannot decrypt
   traffic and does not store destinations.
3. Peer soft-leases are 12 h; a device that goes offline without disconnecting keeps its
   address until expiry (swept every 60 s after that).
4. Admin 2FA (TOTP) is schema-ready (`admins.totp_secret`) but not enabled in the UI.
5. The bundled WireGuard tunnel library's native `wg-go` code is built by AGP/CMake at build
   time; supply-chain trust is inherited from the upstream `com.wireguard.android:tunnel` tag.

## Reporting a vulnerability

Email security@ajboi.vpn with steps to reproduce. Do not open a public issue for
vulnerabilities that expose user traffic or key material.
