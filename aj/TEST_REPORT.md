# AJ Android — verification report • 13 December 2026

## Executed in the build workspace

* Compiled application Java and resources against Android API 36, dexed with minimum API 29, assembled and signed `AJ_INTERNET_INTELLIGENCE.apk` with a temporary debug key. Local build used ECJ 3.45, AAPT2, D8 and apksigner directly, **not** a local Gradle build. The sandbox lacked a standard SDK and access to Google Maven. Tooling was acquired via GitHub, PyPI and npm mirrors/packages (Sable android-platforms, jdk4py, aaptjs3 and minapk tooling). For release use a clean official SDK Gradle rebuild, independent review and device QA.
* AAPT2 badging: `ng.aj.internet`, version 1.0 (1), launcher `ng.aj.internet.Main`, min 29, target and compile 36, debuggable. `apksigner verify --min-sdk-version 29 --max-sdk-version 36 --verbose`: verified, APK Signature Scheme v3, one signer. No secure production signing configuration provided.
* `tests/package_check.py`: passed ZIP CRC, resource storage/4-byte alignment, DEX header, checksum, digest, Main reference, absence of ABI-specific native libraries. Compatible by packaging with ARM64, not a device test.
* Delivered build: **58,173 bytes**; SHA-256 `16d881057253edfe063d813239728d02ab0136842290bd6be3bef6fd75d5496a`.
* `bash tests/run.sh` using ECJ as JAVAC: **35 JVM checks passed**. Includes throughput and jitter arithmetic, endpoint and coordinate validation, provider names, radio mappings, offline/usage/DNS/history advice, actual light and standard HTTPS transfers against the local Python origin, progress, cancellation, HTTP 400, refused connection and response limit. No synthetic data is loaded into the application.
* Host SQLite tests passed: schema, insert/replace, sort, limit, isolation and bound input. These execute the SQL extracted from Store.java, not the Android SQLiteOpenHelper lifecycle.

## Not established

No Android emulator, KVM, ADB device or Realme C75x was available locally. No successful Actions run was observed during preparation. The workflow and smoke script are provided, not counted as a pass. No live tests of third-party speed, maps, geocoder or carrier services from Android. No verification of retail availability or actual free venue access. No claim of production readiness.

## Outstanding device QA

1. Install and cold-start on Android 10 and Android 16 ARM64. Use the smoke script on an emulator; inspect all five tabs, back/rotation, keyboard, system insets, large fonts, small screens, memory and crash logs.
2. Switch between Wi-Fi, SIM data, airplane mode, captive portal and VPN. Deny then allow phone/location/usage/notification access. Check the signal, default link counter, operator attribution and unavailable states.
3. Compare light/standard tests with server logs, stop mid-transfer, interrupt a connection and try an unavailable origin. Confirm only completed tests persist after restart and that JSON export works.
4. Verify manual search, map panning and zoom, saved venues offline, directions handoff, geocoder failure and empty coverage. Confirm no automatic Wi-Fi joins.
5. Compare daily, monthly and background buckets against Android after accounting delays. Check threshold alerts, compression and sharing, budget ordering, policy, settings persistence, deletion and low-storage behavior. Run sustained use and battery tests before release.
