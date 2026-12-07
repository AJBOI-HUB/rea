# Building AJBOI VPN

## Android app

### Requirements

- JDK 17
- Android SDK with platform 35, build-tools 35.0.0, NDK 27.x and CMake 3.22+
  (the WireGuard userspace library compiles `wg-go` from source via CMake)
- ~4 GB free disk for the first build

### Commands

```bash
cd ajboi-vpn/android
cp local.properties.example local.properties   # then edit sdk.dir
./gradlew :app:assembleDebug                   # debug APK
./gradlew :app:testDebugUnitTest               # JVM unit tests
./gradlew :app:assembleRelease                 # release APK (unsigned unless signing is configured)
```

APK output: `app/build/outputs/apk/debug/app-debug.apk`.

### Point the app at your control plane

```bash
./gradlew :app:assembleDebug -PajboiApiBaseUrl=https://api.example.net/
```

The default (`https://api.ajboi.vpn/`) is a placeholder and will fail until you deploy a
control plane — the app shows "control plane unreachable" rather than a fake server list.

### Signing a release build

Never commit keystores. The build reads, in order, the environment or `~/.gradle/gradle.properties`:

```
AJBOI_STORE_FILE=/secure/path/ajboi-release.jks
AJBOI_STORE_PASSWORD=...
AJBOI_KEY_ALIAS=ajboi
AJBOI_KEY_PASSWORD=...
```

Or a git-ignored `android/signing.properties` with the same keys. If none are present,
`assembleRelease` produces an **unsigned** APK — the build does not silently fall back to a
debug key.

### Toolchain pinning

| Component                      | Version      | Why                                                            |
| ------------------------------ | ------------ | -------------------------------------------------------------- |
| AGP                            | 8.7.3        | Last 8.x line with the stable Compose/Kotlin pairing used here |
| Gradle                         | 8.11.1       | Matches AGP 8.7.x requirements                                 |
| Kotlin                         | 2.1.10       | Compose compiler ships with the Kotlin plugin                  |
| compileSdk / targetSdk         | 35           | Required by `FOREGROUND_SERVICE_SPECIAL_USE`                   |
| minSdk                         | 24           | WireGuard tunnel library minimum                               |
| `com.wireguard.android:tunnel` | 1.0.20230706 | Newest _published_ release built against compileSdk 34)        |
| Compose BOM                    | 2024.12.01   | Aligned Compose/Material3 versions                             |

Pin a version that is published to Maven Central, not merely tagged upstream: the two do
not line up, and `1.0.20231018` (the newest tag before the 2025 releases) was never
published, so it fails with `ModuleVersionNotFoundException`. Check a candidate against
<https://repo1.maven.org/maven2/com/wireguard/android/tunnel/maven-metadata.xml> first.

To move to the 2025+ WireGuard releases (compileSdk 36), bump `compileSdk`/`targetSdk` to 36,
AGP to 8.10+, Gradle to 8.14, then run:

```bash
./gradlew :app:assembleDebug -PajboiWireGuardVersion=1.0.20250531 -PajboiCompileSdk=36 -PajboiTargetSdk=36
```

## Control plane

```bash
cd ajboi-vpn/backend
npm install
npm test
npm run typecheck
npm start
```

Node.js 22.5+ is required (built-in `node:sqlite`, `--experimental-strip-types`).

## Exit node

```bash
sudo ./infra/scripts/install-exit-node.sh \
  --control-plane-ip 203.0.113.10 \
  --agent-host vpn-lag1.example.net
```

## Local integration environment

```bash
infra/scripts/dev-server.sh up     # real boringtun endpoint + agent on this machine
cd backend && npm start            # control plane on :8080
cd android && ./gradlew assembleDebug -PajboiApiBaseUrl=http://10.0.2.2:8080/
```

Two things make that URL work, and only in a debug build:

- `net/AjboiApi.kt` accepts plain HTTP only for `localhost`, `127.0.0.1` and `10.0.2.2`, and only
  when `BuildConfig.DEBUG` is set. A release build rejects the URL at construction time.
- `app/src/debug/res/xml/network_security_config.xml` permits cleartext for exactly those three
  hosts. The release config (`app/src/main/res/xml/`) permits none.

On a **physical device** `10.0.2.2` means nothing; use your machine's LAN address instead:

```bash
# phone and laptop on the same Wi-Fi
adb reverse tcp:8080 tcp:8080
./gradlew assembleDebug -PajboiApiBaseUrl=http://127.0.0.1:8080/
```

`adb reverse` tunnels the port over USB, so the phone still talks to `127.0.0.1` and no LAN
cleartext exception is needed. For anything beyond local development, put the control plane
behind TLS and pass its `https://` URL.

## Verification checklist before shipping

```bash
cd backend   && npm test && npm run typecheck
cd infra     && node test/local-e2e.mjs && node --test test/agent.test.mjs
cd android   && ./gradlew :app:testDebugUnitTest :app:assembleDebug
```
