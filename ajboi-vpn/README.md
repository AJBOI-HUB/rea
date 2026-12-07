# AJBOI VPN

Free, no-ads WireGuard VPN for Android — with its own control plane, exit-node agent and
operator dashboard. Premium dark UI, real encrypted tunnels, no account, no tracking SDK.

```
android/   Kotlin + Jetpack Compose app (com.ajboi.vpn), real WireGuard via com.wireguard.android:tunnel
backend/   TypeScript control plane: directory, peer leases, admin API, dashboard
infra/     Exit-node agent, provisioning script, local dev exit node
docs/      Architecture, security model, runbook, build + test results
```

## Status — read this before anything else

| Layer                   | State                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------- |
| Control plane           | Implemented, 41 automated tests passing, dashboard smoke-tested over HTTP                               |
| Exit-node agent         | Implemented, 5 tests passing, driven end-to-end by the control plane                                    |
| Local dev exit node     | Implemented (boringtun + agent via docker compose), RFC 7748 key check passing                          |
| Android app             | Fully implemented (tunnel service, 5 screens, encrypted key storage) — **not compiled in this sandbox** |
| Production exit servers | **None provisioned.** The app shows "Awaiting server provisioning" until you deploy one                 |

The sandbox that produced this had no JDK, Android SDK, device or Docker, and could not reach
Google Maven or Maven Central, so the APK could not be built here. Everything server-side was
executed. See [`docs/TEST_RESULTS.md`](docs/TEST_RESULTS.md) for the exact split between
tests that ran and the device acceptance tests that still must be run on hardware.

## Quick start

### 1. Control plane

```bash
cd backend
npm install
AJBOI_BOOTSTRAP_EMAIL=you@example.com \
AJBOI_BOOTSTRAP_PASSWORD="$(openssl rand -base64 24)" \
  node --experimental-strip-types scripts/create-admin.ts
npm start                       # http://localhost:8080/admin/
```

### 2. A real WireGuard exit node on your machine

```bash
cd infra
./scripts/dev-server.sh up      # boringtun on udp/51820 + agent on 8788
```

Register the printed public key + agent URL in the dashboard, click **Probe**, and the node
goes `online`.

### 3. The app

```bash
cd android
cp local.properties.example local.properties     # set sdk.dir
./gradlew :app:assembleDebug -PajboiApiBaseUrl=http://10.0.2.2:8080/
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Then run the 14-step device checklist in [`docs/TEST_PLAN.md`](docs/TEST_PLAN.md).

## What makes this a real VPN and not a mock

- The tunnel is `com.wireguard.android.tunnel`'s userspace `wg-go` inside a `VpnService`; the
  app never touches raw sockets itself.
- `CONNECTED` is only shown after the backend reports a fresh handshake **and** an exit IP
  was fetched through the tunnel and differs from the pre-tunnel IP. There is no progress
  animation standing in for work.
- Private keys are generated on the device and never sent anywhere; the API returns
  `privateKey: ""` by contract, and a test asserts it.
- The control plane refuses to hand out a config unless the exit-node agent accepted the peer.
- Server list, countries, IPs and capacity all come from registered infrastructure. Nothing is
  invented; an empty directory renders an empty state.

## Security posture in one paragraph

WireGuard (ChaCha20-Poly1305, Curve25519, per-peer preshared key), HTTPS-only control plane,
scrypt-hashed admin passwords, HttpOnly + SameSite=Strict sessions with CSRF tokens,
RBAC (owner/operator/readonly), SQLite-backed rate limits, audit log without payloads, client
profiles sealed with a non-exportable Android Keystore key, no analytics, no ad SDK, no
browsing-history logging. A VPN hides your IP from sites; it does not make you anonymous — the
app says so in-product. Details: [`docs/SECURITY.md`](docs/SECURITY.md) and
[`docs/PRIVACY_POLICY.md`](docs/PRIVACY_POLICY.md).

## Docs

- [Architecture](docs/ARCHITECTURE.md) · [Security model](docs/SECURITY.md)
- [Operations runbook](docs/RUNBOOK.md) · [Build guide](docs/BUILD.md)
- [Test results](docs/TEST_RESULTS.md) · [Device test plan](docs/TEST_PLAN.md)
- [Privacy policy](docs/PRIVACY_POLICY.md) · [Licenses](docs/THIRD_PARTY_LICENSES.md)

## Licence

Application code: MIT (see repository root `LICENSE`). Bundled dependencies retain their own
licences — see [`docs/THIRD_PARTY_LICENSES.md`](docs/THIRD_PARTY_LICENSES.md).
