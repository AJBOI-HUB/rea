# AJ VIDEO PLAYER

Premium, fully offline native Android video player — cinematic black/graphite UI with electric-purple accents, built for modern phones including the Realme C75x on Android 16.

## Install

Download **`release/AJ-Video-Player-v1.0.4.apk`** (328,534 bytes, SHA-256 `b7da5d83d04e1045b8fec0cdfe22b985db1e220389ce49e509783f70bfeeae4e` (v1.0.4)), copy it to your phone and open it. Android may ask you to allow installs from the source — that is normal for a directly installed APK. No account, ads, subscriptions, or internet connection are used. The app declares **no INTERNET permission**.

- Package: `com.aj.videoplayer`
- minSdk 24 (Android 7+) · targetSdk 36 (Android 16) · compileSdk 37
- Permissions: `READ_MEDIA_VIDEO`, `READ_MEDIA_AUDIO`, `READ_EXTERNAL_STORAGE` (≤ API 32), `WAKE_LOCK`

## Features

**Library** — MediaStore auto-discovery with SAF browse fallback, thumbnails, folders, Recent, Favourites, search, sorting (date/name/duration/size), compact list rows by default (grid toggle in the top bar), rescan, continue-watching card, and resume positions.

**Player** — VLC-style display: auto-rotation to the video orientation, immersive full-screen, Best fit / Fill (crop) / Stretch / Original / 16:9 / 4:3 / 16:10 / 1:1 aspect modes (tap **Fit**), pinch-to-zoom with drag-to-pan, face video Play/pause, ±10 s buttons and double-tap seek, left-side brightness gesture, right-side volume gesture, horizontal-scrub gesture, seek bar, playback speed 0.5×–2×, portrait/landscape + fullscreen, auto-hiding controls, screen lock, sleep timer, audio-track selection, embedded + external SRT subtitles with size/position/±60 s sync, and graceful codec-error handling.

**Private Vault (genuinely encrypted)** — 4–8 digit PIN (create/confirm/change), PBKDF2-HMAC-SHA256 PIN verification, an Android-Keystore-backed non-extractable AES-256 master key wrapping a random per-video key, and chunked AES-256-GCM encryption (1 MiB chunks, unique IVs, chunk index bound as AAD) stored in the app-private vault directory. Videos play through a seekable decrypting data source — no plaintext temp files. The vault auto-locks when the app backgrounds, and supports import, export (decrypted copy via SAF), and confirmed permanent delete.

## Build from source (Rebuild.sh)

Zero-dependency offline pipeline (no Gradle/AndroidX downloads):

```bash
./build.sh   # aapt2 -> javac (--release 11) -> d8 -> zipalign -> apksigner (v2/v3)
```

Requires a JDK 17 and Android build-tools 36.1 + platform android-37.0 (paths overridable via `SDK`/`JDK` env vars in `build.sh`). A signing keystore is generated automatically on first build if `keystore.jks` is absent — keep yours private; it is git-ignored.

Source layout: `src/com/aj/videoplayer/` — `MainActivity`, `App` (vault auto-lock), `data/` (scanner, store, thumbnails), `player/` (PlayerActivity, MediaInspector, SrtParser, SubtitleController), `vault/` (VaultManager, EncryptedMediaDataSource), `ui/` (adapters), `model/`, `util/`.

## Known limitations

- Playback uses the platform MediaPlayer + hardware decoders; containers/codecs the device decoder cannot handle (e.g. some MKV/AV1/HEVC profiles) show an error dialog — nothing crashes.
- Audio-track switching and speed changes depend on device mediacodec support; the app falls back gracefully with a message.
- Embedded subtitle *text* tracks are extracted and rendered by the app's own SRT-style renderer; bitmap (image-based) subtitle tracks cannot be rendered this way.
- The vault PIN cannot be recovered if forgotten — by design; encrypted videos would be permanently inaccessible.
- Tested here by compilation, packaging, signature and badging verification only — there is no Android device/emulator in the build environment, so on-device playback tests were **not** performed. See `BUILD_REPORT.md`.
