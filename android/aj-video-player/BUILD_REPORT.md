# AJ Video Player v1.0 — Build & Test Report

Date: 2026-12-30 · Device target: Realme C75x / Android 16 · Package: `com.aj.videoplayer`

## Artifact

| Item | Value |
|---|---|
| APK | `release/AJ-Video-Player-v1.0.2.apk` |
| Size | 328,534 bytes |
| SHA-256 | `947bae34b209ff71727d13fc013d2ae4ff7f48830e9aa5cad0eee978034e99b7` |
| versionCode / versionName | 3 / 1.0.2 |
| minSdk / targetSdk / compileSdk | 24 / 36 / 37 |
| Permissions | READ_MEDIA_VIDEO, READ_MEDIA_AUDIO, READ_EXTERNAL_STORAGE (≤32), WAKE_LOCK — **no INTERNET** |
| Signing | RSA-2048, cert SHA-256 `1af96b5f010393963b981deab31fa249c6e786b82da3ba5a5308dba71f37e0b5` |

## Verification actually performed in this environment

- [x] **Compilation** — 16 Java sources compiled with `javac --release 11` against android-37.0 `android.jar`; resources compiled/linked with `aapt2` (build-tools 36.1.0). Two compile error rounds were found and fixed (`R` import / checked exceptions, then nav-button API + color-resource fixes) before the clean build.
- [x] **Packaging** — `d8 --min-api 24`, 66 entries in final APK including `classes.dex`, adaptive + legacy density icons (mdpi→xxxhdpi, incl. round) and splash PNG. DEX class inventory confirmed all 15 app classes present (App, MainActivity, LibraryStore, MediaStoreScanner, ThumbnailLoader, Video, MediaInspector, PlayerActivity, SrtParser, SubtitleController, FolderAdapter, VideoAdapter, Format, EncryptedMediaDataSource, VaultManager).
- [x] **Signature** — `apksigner verify --verbose`: **Verifies** (v2 ✓, v3 ✓, 1 signer).
- [x] **Alignment** — `zipalign -c -p 4`: OK.
- [x] **Badging** — `aapt2 dump badging`: correct package, label "AJ Video Player", launchable `MainActivity`, minSdk 24, targetSdk 36, icon densities 160–640 + anydpi, no INTERNET permission.
- [x] **Offline check** — no `INTERNET` permission in badging; DEX contains no HttpURLConnection/OkHttp references.
- [x] **Icon render check** — generated 1024/512 PNG icons visually inspected (purple gradient medallion, white play glyph on deep graphite).

## NOT performed (no device/emulator/ADB in this sandbox)

Installation & launch on hardware, storage-permission flows, real video discovery/playback/seeking/rotation, speed/track/subtitle behaviour, PIN + vault encrypt/play/export on device, and Android 16 behaviour on the Realme C75x. These require a physical phone or emulator — please run the on-device checklist in the delivery message. Nothing above is claimed as passed.

## Build environment constraints discovered

This sandbox has no Java/Android SDK preinstalled and Google/Maven/Gradle hosts are unreachable, so the APK was built with a zero-dependency manual pipeline downloaded as archives (Temurin JDK 17.0.20.1+1, build-tools r36.1, platform-37.0) — see `build.sh`. No Media3/ExoPlayer AAR was obtainable offline; playback therefore uses the mature platform `MediaPlayer`/`MediaExtractor` with hardware decoding, which is also the most compatible engine for MP4/3GP/WebM and device-supported MKV.

## Known limitations

See `README.md` (codec support follows the device decoder; image-based subtitle tracks unsupported; vault PIN unrecoverable by design).

## Post-release hotfix (v1.0.1)

v1.0 crashed instantly on launch: `MainActivity.updateNavStyles()` passed a **drawable** resource ID (`R.drawable.nav_active_bg`) to `Resources.getColor()`, which throws during `onCreate` before the first frame. Fixed by using `setBackgroundResource(...)`. Also hardened startup: bottom-nav container corrected to horizontal (programmatic buttons now distribute width properly), the header logo changed from a questionable `<path>` inside `<layer-list>` to a proper vector drawable, and the splash overlay gained a hard 1.8s hide fallback. Rebuilt and re-verified (compile, apksigner v2/v3, zipalign, badging). Note: v1.0.1 is signed with a new keystore (the v1.0 key was not preserved), so uninstall v1.0 before installing v1.0.1. On-device launch still needs confirmation on the target phone.

## v1.0.2 — VLC-style display fit

User feedback: video did not use the phone screen well. The player always used `SCALE_TO_FIT` inside a full-screen surface in the current orientation, and the old fullscreen toggle always forced landscape. v1.0.2 adds a display engine: immersive by default, one-time auto-rotation to the video's orientation (landscape video -> landscape, portrait video -> portrait), explicit surface sizing for Best fit / Fill (crop) / Stretch / Original / 16:9 / 4:3 / 16:10 / 1:1 (persisted preference, **Fit** button + settings menu), a rotation cycle button (Auto/Portrait/Landscape), and two-finger pinch zoom (1x-5x) with drag-to-pan while zoomed. Refit on surface/config changes. Verified by compilation, apksigner v2/v3 (same certificate as v1.0.1, so it updates in place), zipalign and badging; on-device visual confirmation still pending on the target phone.
