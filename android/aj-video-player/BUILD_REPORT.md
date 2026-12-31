# AJ Video Player v1.0 — Build & Test Report

Date: 2026-12-30 · Device target: Realme C75x / Android 16 · Package: `com.aj.videoplayer`

## Artifact

| Item | Value |
|---|---|
| APK | `release/AJ-Video-Player-v1.0.4.apk` |
| Size | 328,534 bytes |
| SHA-256 | `b7da5d83d04e1045b8fec0cdfe26b985db1e220389ce49e509783f70bfeeae4e` |
| versionCode / versionName | 5 / 1.0.4 |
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

## v1.0.3 — auto subtitles, tap-to-pause, fitted homepage

1. **Auto subtitles:** on playback start the player now (a) searches for a matching external `.srt` in the same folder (MediaStore Files by relative path + name prefix, then direct-file fallback; exact `name.srt` preferred, then phone-language suffix, then English), and (b) otherwise auto-selects the best embedded text track (phone language first, then English). A previous global subtitles-off choice is still respected. Previously embedded auto-selection existed but external files required manual picking and embedded always took track 0.
2. **Tap-to-pause:** single tap on the picture now toggles play/pause (pausing shows and keeps the controls). Previously single tap only toggled control visibility, and an `ACTION_UP` handler forced controls visible on every tap-up, fighting the gesture detector. Double-tap left/right still seeks, double-tap centre still toggles play.
3. **Homepage structure:** default view is now compact 96dp list rows (124x80dp thumbnail + title/meta) that fit the phone screen; the top-bar toggle switches to 2-column poster cards whose height was reduced 188dp -> 152dp so they no longer stretch full-screen. Verified by compilation, apksigner v2/v3 (same certificate, in-place update), zipalign, badging, and APK content checks (row layout + auto-subtitle code present in DEX). On-device confirmation still pending.

## v1.0.4 — subtitle display + embedded extraction fix

Two root-cause bugs remained after v1.0.3: (1) the subtitle TextView starts `GONE` in the layout and `SubtitleController` never set it visible, so cues could never appear on screen; (2) `MediaInspector` joined raw extractor sample bytes with newlines and fed them to the SRT parser without timestamps, which cannot work for container text tracks (MKV per-sample events, MP4 tx3g binary, WebVTT/ASS samples). Fixes: controller now toggles visibility with the active cue (and a suppressed state for screen-lock); extractor builds cues from per-sample timestamps with mime-specific decoding (tx3g length-prefixed text, ASS Dialogue timings, SRT/VTT timing blocks, plain per-sample text with next-sample end times); `SrtParser` gained ASS support and handles WebVTT cue-identifier lines; auto-match now accepts `.srt`/`.vtt`/`.ass`. Verification: clean build, apksigner v2/v3, zipalign, badging, DEX content checks, and a JVM run of `SrtParser` over SRT/VTT/ASS samples (all passed with expected cue times/text). On-device playback confirmation still pending.
