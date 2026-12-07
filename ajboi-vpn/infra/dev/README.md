# Local development exit node

For integration testing only. Produces a **real** WireGuard endpoint on your machine so the
app can complete a genuine handshake without renting a server.

## Prerequisites

- Docker with the compose plugin
- `python3` (key generation uses the stdlib only; see `scripts/wgkeygen.py`)

`./scripts/dev-server.sh keys` generates/prints the key pair and agent token without starting
containers — useful if you only need the values to register a node by hand.

## Start

```bash
cd ajboi-vpn/infra
./scripts/dev-server.sh up
```

This generates a Curve25519 key pair (verified against the RFC 7748 test vector), writes
`dev/state/wg0.conf`, and starts:

- `boringtun` (Cloudflare's userspace WireGuard) on UDP 51820
- the AJBOI agent on TCP 8788

The script prints the server public key and agent token, plus the exact `curl` command to
register the node with the control plane.

## Wire the control plane

```bash
cd ../backend
cp .env.example .env                 # set AJBOI_DB_PATH etc.
node --experimental-strip-types scripts/create-admin.ts
node --experimental-strip-types src/server.ts
```

Then register the node (the script prints a ready-made command), click **Probe** in the
dashboard, and the server flips to `online`.

## Point the phone at it

```bash
cd ../android
./gradlew assembleDebug -PajboiApiBaseUrl=http://<your-lan-ip>:8080/
```

Use `10.0.2.2` instead of your LAN IP when running the Android emulator.

## Teardown

```bash
./scripts/dev-server.sh down
```

Keys under `dev/state/` are git-ignored; delete the directory to start fresh.
