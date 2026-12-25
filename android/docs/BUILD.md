# Building AJ Movie AI

Two ways to build the app. The APKs in `android/artifacts/` were produced with **option A**,
because this repository's build container has no Android SDK, no Gradle and no access to
`dl.google.com`. Option B is what you want on a normal workstation or in Android Studio.

---

## Option A — `scripts/build-android.sh` (reproduces the shipped APKs)

Only requirement: a JDK 17+ (`java` on `PATH`, or `JAVA_HOME` set). Everything else is fetched
from public package registries on the first run and cached in `~/.cache/aj-toolchain`:

| Tool | Source | Used for |
| --- | --- | --- |
| kotlinc 2.x | npm `kotlin-compiler` | compiling the 9k lines of Kotlin |
| aapt2 | npm `aaptjs3` | resource compilation and linking |
| `android.jar` (API 34), `d8`/`r8`, `apksigner`, debug keystore | npm `@drxiaozhi/minapk` | dexing, shrinking, signing |
| JRE | PyPI `jdk4py` (only if no JDK is present) | running the above |

```bash
cd android

# debug build  → dist/aj-movie-ai-1.0.0-debug.apk
bash scripts/build-android.sh debug

# release build → dist/aj-movie-ai-1.0.0-release.apk (R8 + apksigner)
bash scripts/build-android.sh release

# release without R8 (useful when investigating a shrinker problem)
bash scripts/build-android.sh release --no-r8
```

Environment overrides:

| Variable | Default | Meaning |
| --- | --- | --- |
| `AJ_TOOLCHAIN` | `~/.cache/aj-toolchain` | where the downloaded toolchain lives |
| `AJ_KEYSTORE` | `android/keystore/aj-release.jks` | release keystore path |
| `AJ_KEYSTORE_PASS` | `ajmovieai` | store/key password (alias `ajmovieai`) |
| `AJ_PACKAGE` | `ai.ajmovie.assistant` | applicationId override |

Output of a successful run (abridged):

```
[build] kotlinc ................ 48 files
[build] R8 (release shrink/optimise)
[build] packaging
[build] verifying signature .... Verifies / v2 scheme: true / v3 scheme: true
  package: name='ai.ajmovie.assistant' versionCode='1' versionName='1.0.0'
  minSdkVersion:'26'
  targetSdkVersion:'34'
[build] APK ready: .../dist/aj-movie-ai-1.0.0-release.apk (212K)
```

The script is strict (`set -euo pipefail`) and never writes an APK it has not signed and
re-verified with `apksigner verify`.

### Signing

* **Debug APK** — signed with the standard `android` debug key (`androiddebugkey`).
* **Release APK** — signed with the project keystore. The keystore is generated on the first
  release build and is **deliberately not committed** (`android/.gitignore`). Keep a backup of
  `keystore/aj-release.jks` if you plan to publish updates: Android refuses to install an update
  signed with a different key.

```bash
# create your own keystore instead of the generated one
keytool -genkeypair -v -keystore keystore/aj-release.jks -alias ajmovieai \
        -keyalg RSA -keysize 4096 -validity 10000 \
        -storepass "$AJ_KEYSTORE_PASS" -keypass "$AJ_KEYSTORE_PASS" \
        -dname "CN=AJ Movie AI, O=AJ, C=NG"

# verify any build yourself
$ANDROID_HOME/build-tools/34.0.0/apksigner verify --print-certs dist/aj-movie-ai-1.0.0-release.apk
```

---

## Option B — Gradle / Android Studio

`settings.gradle.kts`, `build.gradle.kts`, `app/build.gradle.kts` and `gradle.properties` are
included and point at the non-standard folder layout (`app/src/main/kotlin`, `app/res`).

Requirements: Android Studio Hedgehog+ (or Gradle 8.0 + JDK 17) with the Android SDK 34
build-tools installed.

```bash
cd android
gradle assembleDebug      # or: ./gradlew assembleDebug
gradle assembleRelease    # minified; signed with the debug key unless you configure one
```

Notes:

* AGP **7.4.2** is pinned because `app/AndroidManifest.xml` keeps the legacy `package`
  attribute that `aapt2` needs in the script build; AGP 8 removed support for it. If you prefer
  AGP 8, move the package into `namespace` in `app/build.gradle.kts` and delete the attribute
  from the manifest (the script build then needs `--rename-manifest-package`).
* Gradle release builds use the debug signing config by default — configure
  `signingConfigs { create("release") { … } }` or a `keystore.properties` file before publishing.
* No AndroidX, no Compose, no third-party runtime dependencies: `dependencies { }` contains only
  the Kotlin stdlib. If a Gradle sync complains about AndroidX, keep `android.useAndroidX=false`.

---

## Published artifacts

| File | Size | Google Drive | GitHub |
| --- | --- | --- | --- |
| `aj-movie-ai-1.0.1-release.apk` | 222,487 B | <https://drive.google.com/file/d/1yzKWOsaaQdKiKukpBd8scrZ6X8tzQj3R/view> | <https://github.com/AJBOI-HUB/rea/releases/tag/aj-movie-ai-v1.0.1> |
| `aj-movie-ai-1.0.1-debug.apk` | 1,086,942 B | <https://drive.google.com/file/d/1i5N8QUqhhR4tB5TrChDng8jJDK0WfBDI/view> | same release / `android/artifacts/` |

Both were built with `scripts/build-android.sh` (release goes through R8 and `apksigner`;
`verify-apk.py` re-checks 23 invariants afterwards). The GitHub
release page links the APKs from the repository itself, because binary asset uploads
(`uploads.github.com`) are unreachable from the build environment; the Drive copies are direct
uploads.

## Verifying a build

```bash
# 1. unit tests on the caption logic (JVM only, no device)
bash scripts/run-tests.sh

# 1b. replay scripted dialogues through the real caption pipeline and print the timeline
bash scripts/simulate-captions.sh

# 2. static APK verification: manifest, components, signature, dex references, R8 keep rules
python3 scripts/verify-apk.py artifacts/aj-movie-ai-1.0.0-release.apk \
        "$HOME/.cache/aj-toolchain/android/android.jar"

# 3. install on a device
adb install -r artifacts/aj-movie-ai-1.0.0-release.apk
adb logcat -s AJMovieAI:V AndroidRuntime:E
```

`verify-apk.py` needs `pip install androguard`.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| `kotlinc needs java` | Put the JDK `bin` on `PATH`, not just `JAVA_HOME`. |
| `aapt2: error: <manifest> must have a 'package' attribute` | The manifest's `package` attribute was removed — the script build needs it (see the AGP note above). |
| `E10 ... malformed kotlin.Metadata` in the R8/D8 log | Harmless Kotlin-metadata noise; the build still produces a valid dex. |
| `akp signing ... JAR signing: false` | Expected: v1 (JAR) signing is skipped, v2+v3 are applied. Android 7+ installs fine. |
| Release APK crashes with `NoClassDefFoundError` | R8 removed something that is only referenced reflectively — add a `-keep` rule in `app/proguard-rules.pro` (enums, services and providers are already listed). |
