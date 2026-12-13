# AJ INTERNET INTELLIGENCE

**CONNECT SMARTER. SPEND LESS. STAY CONNECTED.**

Native Android app, independent of the TypeScript project in the parent directory. Java, Android Views, SQLiteOpenHelper, HTTPS and system storage pickers. No application libraries, accounts, trackers or required private server. Minimum Android 10 (29), target Android 16 (36), package `ng.aj.internet`. The universal DEX package has no native ABI or native page-size dependency. [Verification status and device checklist](TEST_REPORT.md).

## Install for testing

1. Download `AJ_INTERNET_INTELLIGENCE.apk` from the delivery attachment or extract it from the Actions ZIP. Check its SHA-256 against the report **only for the attached build**. Rebuilds have different signatures and hashes.
2. On the Realme C75x, open Files → Downloads and tap the APK. If Android requests permission, allow **Install unknown apps** for that file manager only. Install and open AJ, then turn that permission off again. Do not bypass security warnings or device policy. No root or developer mode required.
3. Start with a light Connectivity Analysis (~625 kB plus overhead). Android may bill all traffic normally. Permissions are optional. If a differently signed previous build is installed, export the data first, then uninstall it before installing this build. Uninstalling deletes local data; exported JSON is for reporting, not restoration.

For an authorized USB debugging device: `adb install -r AJ_INTERNET_INTELLIGENCE.apk` and `adb shell am start -W -n ng.aj.internet/.Main`.

## Features and interpretation

* **Home:** Android default transport and validation, reported operator and radio where accessible, signal where exposed, foreground default-link losses, usage, previous timestamped readings and rule-based advice. Link switches may count as losses; this is not continuous uptime. Android can report LTE on non-standalone 5G. A roaming operator may not match the SIM brand. Wi-Fi history is grouped together, not by SSID. No invented numbers.
* **Discover:** enter a place or decimal `latitude, longitude`, use approximate location, or drag/zoom and search the crosshair. Network location and Android geocoding vary by device. The optional street layer requires a connection on first load. Tap a pin or list row for attribution, access notes, save/remove, centring and external Google Maps directions. Distances are straight-line from the map centre. Only personally confirmed public venues should be added; contributions stay on device. No password collection, auto-join, Wi-Fi scanning, carrier bypass or free data generation.
* **Data Saver:** Android NetworkStats buckets for AJ Wi-Fi/mobile daily and month-to-date usage and default/background state where supported. The system can lag, omit incomplete buckets or restrict access. Since-boot counters use TrafficStats. Device totals require optional Android Usage access, not individual app inspection. Daily history samples are refreshed on visits, not by a background service. 10 MB is a fixed warning threshold, not a statistical anomaly score. Optional notifications are evaluated when visiting Home/Data Saver. Photo compression uses the system picker, saves a new JPEG to Pictures and opens the share sheet. An already small file might not shrink.
* **Intelligence:** newest 100 tests for comparisons and charts, full JSON export, and a budget-filterable snapshot of 30-day packages. Arithmetic means describe personal observations only. Main GB excludes restricted bonuses. Source pages reviewed 13 Dec 2026: [MTN](https://www.mtn.ng/data-plans-overview/), [Airtel](https://www.airtel.com.ng/data/data_offers/data_plans), [Glo](https://www.gloworld.com/ng/glo-revised-data-bundles). [9mobile/T2](https://t2mobile.com.ng/) is supported in measured comparisons; no comparable current pricing was established. All prices are unverified for live purchase. Confirm offers with your operator. Edit `Reports.java` and the review date together for future snapshots.
* **Settings:** navy/black, light tests, street tiles, in-app alerts, optional notifications, test origin, permission management, privacy policy, JSON export and system clear-data request. Clearing AJ cannot erase Android counters or external exports. History, saved places, usage summaries, plan comparisons and compression work without a remote account. Saved places and reports may be sensitive. Data is in the app sandbox, backup disabled; JSON exports are not encrypted. Do not enter secrets. The debug build is not appropriate for production distribution.

## Build from source

Open **aj/**, not the repository root, in Android Studio or use JDK 17, Gradle 8.11.1 on PATH, Android SDK command-line tools, `ANDROID_HOME` pointing to the SDK, accepted SDK licenses, and access to Google Maven and Maven Central. No wrapper is bundled. From `aj/`:

```sh
sdkmanager 'platforms;android-36' 'build-tools;35.0.0' 'platform-tools'
bash tests/run.sh  # also requires Python 3.9+, OpenSSL and keytool
gradle :app:assembleDebug
cp app/build/outputs/apk/debug/app-debug.apk AJ_INTERNET_INTELLIGENCE.apk
python3 tests/package_check.py AJ_INTERNET_INTELLIGENCE.apk
"$ANDROID_HOME/build-tools/35.0.0/apksigner" verify --verbose AJ_INTERNET_INTELLIGENCE.apk
```

CI: `.github/workflows/aj-android.yml` (**AJ Android**) targets pushes changing `aj/**` or the workflow. Ensure Actions is enabled on the fork. Once on the default branch it also supports **Run workflow**. Open [Actions](https://github.com/AJBOI-HUB/rea/actions) → AJ Android → select the run for your commit → Artifacts → **AJ_INTERNET_INTELLIGENCE** → unzip. Alternatively `gh run list --branch arena/ba44b20d-rea` then `gh run download RUN_ID -n AJ_INTERNET_INTELLIGENCE -D artifacts`. An artifact exists only after upload succeeds. Check the later emulator step separately. From repository root run `bash aj/tests/smoke.sh` with one unlocked Android 16 emulator attached, the APK in `aj/`, and adb plus Python on PATH.

## APIs and self-hosting

No API keys. Remote services receive IPs and the request data; consult their policies before distribution.

* `Probe.java`: default `https://speed.cloudflare.com`, configurable via Settings. Four one-byte HTTPS GET durations averaged for application-layer latency, mean absolute successive differences for jitter, resolver time (possibly cached), one timed download and one upload including HTTP setup/response. Decimal Mbps = 8 × bytes / seconds / 1,000,000. Light: 500,000 down + 125,000 up; standard: 4,000,000 + 1,000,000. Single-stream short tests are not raw capacity, ICMP or packet-loss measurements. Stop cancels best-effort; results are discarded after network changes or app backgrounding. No scheduled probes.
* Optional compatible origin: run `python3 server/probe.py --port 8443` on your own host, bound to loopback. Expose only `GET /__down?bytes=N` (exactly N bytes, 1–4,000,000) and `POST /__up` (drain fixed-length body up to 1,000,000 bytes and return 204) via a trusted, publicly valid HTTPS reverse proxy. Disable caching, buffering and compression; enforce method/body limits, concurrency limits, short timeouts, rate limiting and bandwidth quotas. Avoid access logs. Do not expose the Python development server directly. Use an origin only, without path, credentials or query. Keep TLS keys on the server. A local test harness generates temporary test credentials; the Android client never disables certificate checks.
* `Discover.java`: Android Geocoder, then an explicit 3 km search of up to 40 named `internet_access=wlan` venues via `https://overpass-api.de/api/interpreter`. OSM tags cannot guarantee current public access, fees, registration or safety. Unknown verification dates are stated. `MapView.java` requests only visible [OpenStreetMap](https://www.openstreetmap.org/copyright) tiles when enabled, caches them and uses app identification. [Tile policy](https://operations.osmfoundation.org/policies/tiles/). Respect shared service capacity; switch to a contracted or self-hosted provider before scaling. No bulk download. Directions, web links and shares leave the app.

## Release signing

Do not publish a debug APK. Keep a dedicated release key and protected backup outside Git. Use Android Studio → Generate Signed Bundle or APK → APK, or use the following in a trusted local environment. Let tools prompt securely; do not put passwords in commands, code or logs. Reuse the same key and increment versionCode for updates.

```sh
gradle :app:assembleRelease
BT="$ANDROID_HOME/build-tools/35.0.0"
# Once only, in a protected existing directory:
keytool -genkeypair -keystore "$HOME/private/aj.jks" -alias aj -keyalg RSA -keysize 3072 -validity 10000
"$BT/zipalign" -f 4 app/build/outputs/apk/release/app-release-unsigned.apk aligned.apk
"$BT/apksigner" sign --ks "$HOME/private/aj.jks" --ks-key-alias aj --out AJ-release.apk aligned.apk
"$BT/apksigner" verify --verbose --print-certs AJ-release.apk
```
