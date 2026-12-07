# AJBOI VPN — Test Results

Date: 2026-12-07 · Commit: working tree on `arena/68a7113d-rea`

This file separates what was **executed here** from what **requires hardware this environment
does not have**. No test below is marked passing unless it was actually run.

## Environment limits (read this first)

The build sandbox had: Node.js 22.22.3, Python 3.11, gcc, no JDK, no Android SDK/NDK, no
Android device, no emulator, no Docker, and outbound network restricted to
`github.com`, `codeload.github.com`, `api.github.com`, `registry.npmjs.org`, `pypi.org`,
`files.pythonhosted.org`.

Consequences, stated plainly:

- **The Android app has not been compiled here.** Maven/Google Maven are unreachable, so
  `com.wireguard.android:tunnel` and the AndroidX artifacts cannot be resolved in this
  sandbox. The project targets the exact toolchain versions WireGuard upstream itself ships
  (AGP 8.7.x / Gradle 8.11.1 / Kotlin 2.1.10 / compileSdk 35) to make a first build succeed
  on a normal developer machine or CI runner with SDK access — but that build has **not**
  been observed green in this environment.
- **No APK exists in this repository** and no device install, VPN consent, handshake, or
  battery test has been performed. See "Not yet executed" below.

## Executed and passing

### Control plane — `npm test` (node:test): 41/41 pass

```
# tests 41   # pass 41   # fail 0
```

| Area          | Assertion                                                                                                              |
| ------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Directory     | Publishes registered servers; response contains no `agentToken`, `agent_token`, `private`, `password`, or agent secret |
| Directory     | Starts empty — no fabricated servers                                                                                   |
| Device auth   | Peer issuance without a device token → 401                                                                             |
| Device auth   | Random 256-bit token registers; only SHA-256 stored                                                                    |
| Peer issuance | Correct address (`10.66.0.2/32`), IPv6 `/128`, endpoint, MTU, DNS, `AllowedIPs 0.0.0.0/0, ::/0`                        |
| Peer issuance | Response `privateKey` is empty — control plane cannot leak a client key                                                |
| Peer issuance | Preshared key is canonical WireGuard base64 (44 chars, no base64url chars)                                             |
| Peer issuance | Idempotent for a reconnecting key                                                                                      |
| Peer issuance | Lease rolled back when the agent rejects (502, zero live rows)                                                         |
| Peer issuance | Malformed public key → 400 `invalid_key`                                                                               |
| Peer issuance | Maintenance server → 409; revoked server → gone from directory                                                         |
| Release       | Device releases its own lease (agent peer removed); second release → 404                                               |
| Release       | Device cannot release another device's lease                                                                           |
| Admin auth    | Unauthenticated `/admin/api/overview` → 401                                                                            |
| Admin auth    | Session cookie is `HttpOnly; SameSite=Strict`; CSRF token issued                                                       |
| Admin auth    | Wrong password and unknown user return identical bodies (no enumeration)                                               |
| Admin auth    | Mutation without `x-ajboi-csrf` → 403                                                                                  |
| RBAC          | `readonly` can read, cannot mutate → 403                                                                               |
| Servers       | Registration returns agent token **once**; later reads never include it                                                |
| Servers       | Validation rejects IP-literal hostnames and plaintext agents to public hosts                                           |
| Servers       | Owner revocation cascades peer revocation and removes the server from the directory                                    |
| Audit         | `admin.login`, `server.status`, `server.register`, `server.revoke` recorded; no password in log                        |
| Headers       | `X-Frame-Options: DENY`, CSP `frame-ancestors 'none'`, `nosniff`                                                       |
| Crypto        | scrypt round-trip, unique salts, short passwords refused, tampered hashes rejected                                     |
| Crypto        | Constant-time token comparison matches only on equality                                                                |
| Keys          | WireGuard key format accepts canonical 32-byte base64, rejects wrong length/padding                                    |
| Allocation    | Starts at `.2`, never `.1`; reuse after release; expiry sweep; capacity enforced                                       |
| IPv6          | Deterministic `10.66.0.2 → fd00:0a42:0000::2/128`; disabled when IPv6 off                                              |
| Public model  | `toPublic()` exposes no private key / token hash                                                                       |
| Rate limit    | Fixed window allows N then blocks, resets next window, keys independent                                                |

### Exit-node agent — `node --test test/agent.test.mjs`: 5/5 pass

Real HTTP handler, stubbed `wg` via `AGENT_DRY_RUN`:

- Rejects missing and wrong bearer tokens (401)
- Rejects malformed public key / non-/32 allowed IP (400)
- Accepts a valid peer (201)
- Rejects oversized bodies
- Parses `wg show <if> dump` correctly (bytes, allowed IPs, PSK present/absent)

### End-to-end — `node infra/test/local-e2e.mjs`: PASS (no mocks)

Two live processes (control plane + agent) over real HTTP:

1. Bootstrap owner admin via the CLI, log in (cookie + CSRF)
2. Register a real exit node (real key from `wgkeygen.py`)
3. Probe the agent → node becomes `online` and appears in the public directory
4. Register a device, request a peer → correct config returned, agent accepted the push
5. Release the peer → agent removes it; second release 404
6. Revoke the server → directory empty

### Key generation — RFC 7748 vector: PASS

`infra/scripts/wgkeygen.py` X25519 implementation reproduces the RFC 7748 §6.1 public key
exactly, so generated keys are `wg`-compatible without the `wg` tool present.

### Dashboard — live HTTP smoke test: PASS

`/` → 302 `/admin/`; index/CSS/JS 200; security headers present; login 200 with
HttpOnly+SameSite=Strict cookie; authenticated `/admin/api/overview` 200; unauthenticated
mutation 401.

## Bugs found and fixed during testing (evidence the tests bite)

1. **WireGuard PSK format** — preshared keys were generated as base64**url**, which `wg`
   rejects (`invalid_preshared_key`, caught by the live agent). Now canonical base64; locked
   by a unit test.
2. **Hostname validation** — IPv4 literals passed as hostnames. Now rejected.
3. **Orphan peers** — a peer could be created for a nonexistent device, surfacing as a 500
   from a foreign-key violation. Now an explicit 401 `device_not_registered`.
4. **Address reuse** — a global `UNIQUE(server_id, address)` blocked reusing an address after
   release. Replaced with a partial unique index over live leases only.
5. **Double release** — `DELETE /v1/peers/:id` returned 200 for an already-released lease. Now 404.
6. **IPv6 rendering** — derived ULA addresses produced a malformed hextet. Fixed and pinned.

## Not yet executed — requires hardware/network this sandbox lacks

These are the acceptance criteria from the brief. They are **not** claimed as passing.

| #   | Test                                      | Status                                                                       | How to run                                       |
| --- | ----------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------ |
| 1   | `./gradlew assembleDebug` produces an APK | **not run** (no SDK/Maven)                                                   | `docs/BUILD.md`                                  |
| 2   | APK installs on a real device             | **not run**                                                                  | `adb install app-debug.apk`                      |
| 3   | Android VPN consent dialog                | **not run**                                                                  | tap Connect; system sheet appears                |
| 4   | WireGuard handshake succeeds              | **not run** (needs 1–2 + a live exit node)                                   | Home shows "Connected" only after handshake      |
| 5   | Traffic passes through the tunnel         | **not run**                                                                  | `adb shell curl ifconfig.co` / browser           |
| 6   | Public IP changes vs. remote exit         | **not run**                                                                  | Home compares original vs. public IP             |
| 7   | DNS resolution through the tunnel         | **not run**                                                                  | Diagnostics → DNS check                          |
| 8   | Disconnect restores connectivity          | **not run**                                                                  | toggle off, verify peer released in dashboard    |
| 9   | Wi-Fi ↔ mobile handover                   | **not run**                                                                  | toggle airplane mode / Wi-Fi; watch Reconnecting |
| 10  | Reconnection after tunnel drop            | **not run**                                                                  | `adb shell svc wifi disable` while connected     |
| 11  | Server failure handling                   | **not run**                                                                  | stop the exit node; app should fail over         |
| 12  | No private keys in `logcat`               | **partially verified by design + unit test**; runtime `logcat` sweep pending | `adb logcat \| grep -i 'privatekey\\             | psk'` |
| 13  | DNS / IPv6 leak test                      | **not run**                                                                  | `dnsleaktest.com`, `test-ipv6.com`               |
| 14  | Battery / background behaviour            | **not run**                                                                  | `adb shell dumpsys batterystats`                 |

Run them with the checklist in [`TEST_PLAN.md`](TEST_PLAN.md).

### How these get verified without this sandbox

`ajboi-vpn/.github/workflows/backend.yml` runs, on every push:

- the 41 control-plane tests, 5 agent tests and the live end-to-end script;
- the RFC 7748 key-generation check;
- the Android job: JDK 17 + SDK 35 + NDK 27 + CMake, `:app:testDebugUnitTest`,
  `:app:assembleDebug`, `:app:lintDebug`, and uploads the produced debug APK as an artifact.

The Android job is the gate for acceptance criteria 1-2. Criteria 3-14 need a physical device
and a provisioned exit node; the workflow cannot assert them and does not pretend to.

## Honest summary

- Server-side and protocol logic: implemented and tested against real HTTP, real crypto and a
  real WireGuard agent protocol.
- Android tunnel engine: implemented against the documented upstream API, **not compiled**.
- No production exit server exists. The app is awaiting provisioning; the directory is empty
  until an operator registers one, and the UI says exactly that.
