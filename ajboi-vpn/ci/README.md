# CI for ajboi-vpn

The workflow that actually runs lives at the repository root:

```
.github/workflows/ajboi-vpn.yml
```

GitHub only executes workflows from the root `.github/workflows/`, so that is the only place a
real CI definition can live. An earlier draft sat in this directory as a ready-to-copy file; it
has been removed so there is exactly one definition to keep correct.

## What runs

Two independent jobs, triggered by changes under `ajboi-vpn/**` (and on manual dispatch):

**backend** — Node 22 + Python 3 only:

- `npm ci`, `tsc --noEmit`
- the control-plane test suite and the exit-node agent tests
- `infra/test/local-e2e.mjs` (real control plane + real agent over HTTP, no mocks)
- `infra/test/contract-capture.mjs`, then **fails if the captured fixtures differ from what is
  committed** — that catches an API shape change that the Android client has not been updated for
- the RFC 7748 X25519 vector check for `infra/scripts/wgkeygen.py`

**android** — JDK 17 + Android SDK 35:

- `:app:testDebugUnitTest` (unit-test report uploaded even on failure)
- `:app:assembleDebug`
- `:app:lintDebug`
- uploads `ajboi-vpn-debug-apk` as an artifact (30-day retention)
- inspects the built APK with `aapt2` and fails unless the package id, SDK range, both
  `VpnService` declarations, `BIND_VPN_SERVICE`, and `allowBackup=false` are all present

## Running the same steps by hand

```bash
# server side (no SDK needed)
cd ajboi-vpn/backend && npm ci && ./node_modules/.bin/tsc --noEmit
node --experimental-strip-types --test test/*.test.ts
cd ../infra && node --test test/agent.test.mjs && node test/local-e2e.mjs

# android
cd ../android && ./gradlew :app:testDebugUnitTest :app:assembleDebug :app:lintDebug
```

## Why the android job matters

The development sandbox where this feature was written has no Android SDK and cannot reach
Maven Central or Google Maven, so the app there is type-checked and unit-tested against stubbed
platform signatures but never built. The `android` job is the first place the app is compiled
against the real `com.wireguard.android:tunnel`, AndroidX and Compose artifacts, and its
artifact is the installable APK.
