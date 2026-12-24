# AJ STUDIO

**DISCOVER. LISTEN. DOWNLOAD. ANYWHERE.**

A premium, Android-first music discovery and offline listening app built with React Native + TypeScript.
AJ STUDIO combines two experiences in one dark, gold-accented interface:

1. **YouTube music discovery** — real YouTube Data API v3 search with genuine videos, channels,
   filters and suggestions, played through YouTube's **official embedded player**.
2. **Legal free music** — unified search across Jamendo, Free Music Archive, Internet Archive,
   ccMixter and Openverse, with licence/attribution shown *before* a real file is downloaded and
   played natively offline.

> **YouTube is never downloaded, ripped, converted or separated into audio.** Download offers exist
> only for catalogue tracks whose source explicitly permits downloading.

---

## Table of contents

- [Feature status](#feature-status)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Quick start](#quick-start)
- [API keys](#api-keys)
- [Build the APK](#build-the-apk)
- [GitHub Actions APK workflow](#github-actions-apk-workflow)
- [Testing](#testing)
- [What is tested vs. what still needs a device](#what-is-tested-vs-what-still-needs-a-device)
- [Download engine](#download-engine)
- [YouTube compliance](#youtube-compliance)
- [Data model](#data-model)
- [Project structure](#project-structure)
- [Known limitations](#known-limitations)
- [Troubleshooting](#troubleshooting)
- [Legal](#legal)

---

## Feature status

| Area | Status |
| --- | --- |
| Five-section navigation (Home, Discover, Search, Downloads, Library) | ✅ Implemented |
| Premium dark / amber-gold design system, ambient gradients, animations | ✅ Implemented |
| YouTube Data API search (song, artist, album, keywords) | ✅ Implemented |
| YouTube search suggestions + local search history | ✅ Implemented |
| YouTube filters (order, duration, definition, region, type) | ✅ Implemented |
| YouTube video details (duration, embeddability, thumbnails, channel) | ✅ Implemented |
| Official YouTube IFrame player (no download, no ad bypass, foreground only) | ✅ Implemented |
| Unified search across 5 legal catalogues | ✅ Implemented |
| Source labels + filters (All / YouTube / Downloadable) | ✅ Implemented |
| Genre filters (Afrobeats, Amapiano, Gospel, Hip-hop, R&B, Pop, Instrumental, Electronic) | ✅ Implemented |
| Licence, attribution, format, size and source shown before download | ✅ Implemented |
| Real downloads with byte-accurate progress | ✅ Implemented |
| Pause / resume from the exact byte (HTTP Range) | ✅ Implemented |
| Cancel, retry, duplicate prevention, persistent records | ✅ Implemented |
| Real file verification (size + audio container magic bytes) | ✅ Implemented |
| Native offline player (play/pause, prev/next, seek, shuffle, repeat, queue) | ✅ Implemented |
| Background playback + notification + lock-screen controls | ✅ Implemented (native, needs device verification) |
| Library: downloads + download history, favourites, playlists, recent, artists, albums | ✅ Implemented |
| Playlist create / rename / delete / reorder / remove | ✅ Implemented |
| Storage manager with per-format totals and safe deletion | ✅ Implemented |
| SQLite persistence (op-sqlite) | ✅ Implemented |
| GitHub Actions release APK workflow | ✅ Implemented |
| Automated UI / end-to-end tests | ❌ Not implemented |
| iOS build | ❌ Not targeted (Android-first) |
| Server-side YouTube proxy implementation | ❌ Not included (the app supports `AJ_PROXY_URL`) |

---

## Architecture

```
┌────────────────────────────────────────────────────────────────────┐
│  Screens (Home · Discover · Search · Downloads · Library · Player)  │
│  React Navigation 7 — bottom tabs + native stack                    │
└───────────────────────────┬────────────────────────────────────────┘
                            │  React context (services, player, library, toasts)
┌───────────────────────────▼────────────────────────────────────────┐
│  Domain logic (pure TypeScript, unit tested)                        │
│  unifiedSearch · libraryLogic · downloadEngine · audioFormats       │
│  youtubePlayback · format / base64 utilities                        │
└───────────────────────────┬────────────────────────────────────────┘
                            │  interfaces (DownloadStore, DownloadTransport, SqlDatabase)
┌───────────────────────────▼────────────────────────────────────────┐
│  Adapters                                                           │
│  HttpRangeTransport (axios + react-native-fs)                       │
│  SqlDownloadStore / SqlLibraryStore / SqlSearchHistoryStore          │
│  YouTubeClient / 5 catalogue providers                              │
│  Track Player service (local files only)                            │
└───────────────────────────┬────────────────────────────────────────┘
                            │
┌───────────────────────────▼────────────────────────────────────────┐
│  Android: SQLite (op-sqlite) · app-specific external storage ·      │
│  Hermes · New Architecture · MediaSession notification              │
└────────────────────────────────────────────────────────────────────┘
```

The important design choice: **the queue, library and verification rules are pure functions and
state machines**, with the native filesystem, SQLite and network behind interfaces. That is why the
download engine, library rules, licence gating and provider parsers can be unit tested on a machine
with no Android SDK.

---

## Tech stack

| Concern | Choice | Version |
| --- | --- | --- |
| Framework | React Native (bare, Hermes, New Architecture) | 0.76.9 |
| Language | TypeScript (strict) | 5.0.4 |
| Navigation | React Navigation native-stack + bottom-tabs | 7.x |
| Database | op-sqlite (SQLite, JSI) | 3.0.7 |
| Downloads | axios + react-native-fs (HTTP Range resume) | 1.7.9 / 2.20.0 |
| Local playback | react-native-track-player (MediaSession) | 4.1.2 |
| YouTube | YouTube Data API v3 + react-native-youtube-iframe (official IFrame API) | 2.4.1 |
| Permissions | react-native-permissions | 4.1.5 |
| Config | react-native-config (`.env` at build time) | 1.7.2 |
| Graphics | react-native-svg (icons, ambient gradients) | 15.8.0 |
| Android | minSdk 24 · targetSdk 35 · Gradle 8.x · JDK 17 | — |

---

## Prerequisites

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | 22.x | `.nvmrc` in the app folder is not required; 22 LTS is used by CI |
| JDK | 17 (Temurin recommended) | Required by Gradle / React Native |
| Android SDK | API 35 + build-tools 35.0.0 | `ANDROID_HOME` must be set |
| Android NDK | 26.1.10909125 | New Architecture native builds |
| CMake | 3.22.1 | New Architecture native builds |
| Watchman | optional | macOS only |
| A device / emulator | Android 7.0+ (API 24) | For runtime verification |

The development sandbox used to build this source did **not** contain Java, Gradle or the Android
SDK, so the Gradle build itself was not executed here. All JavaScript/TypeScript logic, typechecking,
linting and 63 unit tests **were** executed.

---

## Quick start

```bash
cd aj-studio
npm ci

# 1) configure keys (empty values are fine — those sources stay disabled)
cp .env.example .env
# edit .env

# 2) start Metro
npm start

# 3) in a second terminal, with a device/emulator connected
npm run android
```

Useful scripts:

```bash
npm run typecheck     # tsc --noEmit
npm test              # 63 unit tests
npm run lint          # ESLint
npm run generate:assets  # regenerate the bundled fallback cover
npm run bundle        # produce the Android JS bundle
npm run clean         # ./gradlew clean
```

---

## API keys

All keys are read from `.env` by `react-native-config` at **build time**. Empty values are allowed:
the source is simply marked *Not configured* in the UI.

| Source | Key | Where to get it | Required |
| --- | --- | --- | --- |
| YouTube | `YOUTUBE_API_KEY` | [Google Cloud Console](https://console.cloud.google.com/apis/credentials) → create API key → enable **YouTube Data API v3** | For YouTube search/playback |
| Jamendo | `JAMENDO_CLIENT_ID` | [Jamendo developer portal](https://devportal.jamendo.com/) → register an app | For Jamendo results/downloads |
| Free Music Archive | `FMA_API_KEY` | [FMA API](https://freemusicarchive.org/api/) | For FMA results/downloads |
| Internet Archive | — | none | — |
| Openverse | — | none (rate limited) | — |
| ccMixter | — | none | — |

### Securing the YouTube key

A mobile binary cannot keep a secret. Do **both** of the following:

1. In Google Cloud, restrict the key to **Android apps** with package `com.ajstudio` and your
   release SHA-1 fingerprint.
2. For production, set `AJ_PROXY_URL` to a tiny server that injects the key and forwards requests to
   `https://www.googleapis.com/youtube/v3`. The app will call
   `{AJ_PROXY_URL}/youtube/search`, `/youtube/videos`, `/youtube/channels` instead of Google
   directly, so the key never ships in the APK.

---

## Build the APK

### Release APK (local)

```bash
cd aj-studio
npm ci

# fill in .env first (see above)
cd android
./gradlew assembleRelease --no-daemon
```

The APK is written to:

```
aj-studio/android/app/build/outputs/apk/release/app-release.apk
```

Without signing secrets the release build uses the **debug keystore** so the workflow always
produces an installable APK. For Play Store distribution, sign with your own keystore:

```bash
keytool -genkeypair -v -storetype PKCS12 \
  -keystore ajstudio-release.keystore \
  -alias ajstudio -keyalg RSA -keysize 2048 -validity 10000

# then set these environment variables (or GitHub secrets):
export AJ_KEYSTORE_BASE64="$(base64 -w0 ajstudio-release.keystore)"
export AJ_KEYSTORE_PASSWORD="your-store-password"
export AJ_KEY_ALIAS="ajstudio"
export AJ_KEY_PASSWORD="your-key-password"

cd android && ./gradlew assembleRelease --no-daemon
```

Install on a connected device:

```bash
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

### Debug APK

```bash
cd aj-studio/android
./gradlew assembleDebug --no-daemon
# android/app/build/outputs/apk/debug/app-debug.apk
```

### Clean build

```bash
cd aj-studio/android
./gradlew clean
./gradlew assembleRelease --no-daemon
```

---

### Native build notes (React Native 0.76)

Two compatibility fixes ship with the project so a clean `npm ci` +
`./gradlew assembleRelease` works on RN 0.76:

| Fix | Where | Why |
| --- | --- | --- |
| Kotlin opt-in for `FrameworkAPI` | `android/build.gradle` | RN 0.76 annotates `CallInvokerHolderImpl` and friends with `@RequiresOptIn(level = ERROR)`. `@op-engineering/op-sqlite` 3.0.7 calls them, so its Kotlin compilation fails without the opt-in flag. |
| `patch-package` patch for op-sqlite | `patches/@op-engineering+op-sqlite+3.0.7.patch` | op-sqlite 3.0.7 hardcodes `minSdkVersion 21` and links the prefab targets `ReactAndroid::turbomodulejsijni` / `ReactAndroid::react_nativemodule_core`. RN 0.76 requires minSdk 24 for its Hermes tooling and publishes only the `jsi`, `reactnative`, `hermestooling` and `jsctooling` prefab modules. The patch bumps minSdk to 24 and links the `ReactAndroid::reactnative` umbrella target. |

`patch-package` runs automatically through the `postinstall` script, so a plain
`npm ci` applies it. To inspect or regenerate the patch:

```bash
cd aj-studio
npx patch-package @op-engineering/op-sqlite
```

**New Architecture is disabled** (`newArchEnabled=false` in
`android/gradle.properties`). `react-native-fs` 2.20.0 and `react-native-config`
1.7.2 predate the New Architecture, and reading their native constants at import
time is what made the first build close on launch. With the New Architecture off
they load through the classic bridge, and `android/app/build.gradle` adds
`packagingOptions { jniLibs { pickFirsts += [...] } }` because op-sqlite's prefab
dependency then copies React Native's own `.so` files into its AAR, which would
otherwise collide with the copies shipped by `react-android`.

All of these are build-configuration changes: no file under `src/` depends on
them, and the JavaScript API surface of every dependency is unchanged.

### If the app ever closes on launch again

`index.js` registers a `CrashScreen` and `App.tsx` wraps the tree in an
`ErrorBoundary`, so a boot or render failure is printed on screen (message plus
stack) instead of closing silently. Send that text and it points straight at the
failing module.

## GitHub Actions APK workflow

`.github/workflows/aj-studio-apk.yml` runs on `ubuntu-latest`:

1. `npm ci`
2. `npm run typecheck`
3. `npm test -- --ci`
4. `npm run lint`
5. writes `.env` from repository secrets
6. sets up JDK 17, Android SDK, NDK 26.1.10909125 and CMake
7. `./gradlew assembleRelease --no-daemon --stacktrace`
8. uploads `aj-studio/android/app/build/outputs/apk/release/*.apk` as the **aj-studio-apk** artifact

Run it manually from **Actions → AJ STUDIO Android APK → Run workflow**, or push to `main` with
changes under `aj-studio/`.

Optional repository secrets:

| Secret | Purpose |
| --- | --- |
| `AJ_YOUTUBE_API_KEY` | YouTube Data API key |
| `AJ_JAMENDO_CLIENT_ID` | Jamendo client id |
| `AJ_FMA_API_KEY` | Free Music Archive key |
| `AJ_PROXY_URL` | Optional server-side YouTube proxy |
| `AJ_KEYSTORE_BASE64` | Base64 of your release keystore |
| `AJ_KEYSTORE_PASSWORD` | Keystore password |
| `AJ_KEY_ALIAS` | Key alias |
| `AJ_KEY_PASSWORD` | Key password |

Without the keystore secrets the workflow still produces a debug-signed release APK.

---

## Testing

```bash
cd aj-studio
npm run typecheck   # ✅ clean
npm run lint        # ✅ clean
npm test            # ✅ 63 tests / 7 suites
```

### Test suites

| Suite | What it proves |
| --- | --- |
| `audioFormats.test.ts` | MP3/FLAC/OGG/WAV/M4A/AAC/APE/WV/AMR magic-byte detection, empty/truncated/HTML/size-mismatch/format-mismatch rejection |
| `downloadEngine.test.ts` | Queue start, verification, persistence, YouTube refusal, duplicate prevention, pause/resume, cancel + partial cleanup, verification failure, retry, concurrency limit, interrupted-job hydration |
| `youtubePlayback.test.ts` | ID validation, official embed URL construction, thumbnail/watch URLs, embeddability gating, local-file requirement, YouTube download guard |
| `unifiedSearch.test.ts` | Round-robin source interleaving, provider failure isolation, limits, blank query, source filter selection |
| `providers.test.ts` | Jamendo / Openverse / FMA / Internet Archive / ccMixter payload parsing, licence + attribution + download gating |
| `libraryLogic.test.ts` | Playlist CRUD/reorder, favourites toggle, recent dedupe + cap, artist derivation, album derivation, storage totals |
| `format.test.ts` | Durations, ISO-8601 durations, byte sizes, progress clamping, relative time, base64 round-trip |

### What is tested vs. what still needs a device

**Executed and passing in this environment**

- TypeScript strict typecheck of the whole app.
- ESLint over the whole app.
- All domain logic listed above (63 tests).
- Pure provider parsing using realistic API payloads.
- Download state machine with a fake transport/store (including pause/resume and verification).

**Built and verified by GitHub Actions** (this sandbox has no Java/Gradle/Android SDK, so the native
build runs in CI on `ubuntu-latest`):

- `assembleRelease` succeeds and produces a **universal APK** (~76 MB) containing all four ABIs
  (`arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64`), the Hermes JS bundle and three dex files.
- The APK is **signed** (APK Signing Block v2 present) and installs with `adb install -r`.
- CI gates: typecheck, 63 unit tests, lint and the Gradle build all pass in the same run.

**Still requires a device / emulator — not executed anywhere:**

- App launch, navigation gestures and visual QA on a real screen.
- `react-native-youtube-iframe` WebView playback, ads, embeddability errors.
- Real catalogue HTTP downloads, Range resume across a process restart, file verification on disk.
- SQLite persistence across app restarts (schema is exercised by types and SQL, but not on device).
- Track Player foreground service, notification and lock-screen controls.
- Android 13 `POST_NOTIFICATIONS` prompt.
- Background behaviour when the OS kills the process.

These are explicitly listed as **not verified on hardware** rather than claimed as working.

---

## Download engine

`src/services/downloads/` contains a real, resumable download pipeline:

1. **Offer gate** — `DownloadEngine.enqueue()` throws `DownloadNotPermittedError` unless the track
   carries a `download` object. YouTube tracks never do.
2. **Duplicate prevention** — the content key is the normalised file URL (falling back to
   `source:sourceId`). An existing active or completed job is returned instead of starting again.
3. **Range probe** — a HEAD request (with a 1-byte Range fallback) learns the total size and whether
   the server accepts byte ranges.
4. **Chunked transfer** — 512 KiB Range requests are written at an explicit file offset with
   `react-native-fs`. Memory stays flat; pause simply aborts the in-flight request and keeps the
   partial file.
5. **Resume** — the next request starts at the exact byte on disk, including after an app restart
   (`hydrate()` marks interrupted jobs as paused).
6. **Verification** — after the last byte the file is stat'ed, its first 64 bytes are read, and
   `verifyDownloadedFile()` checks a real audio container signature and the expected size before the
   job becomes `completed`. Failures are deleted and surfaced with a meaningful error.
7. **Persistence** — every status transition is written to SQLite (`downloads` table).
8. **Retry** — transient failures retry automatically up to 3 attempts with backoff, and can always
   be retried manually.

Storage location:

```
/storage/emulated/0/Android/data/com.ajstudio/files/AJStudio/Downloads/
```

App-specific external storage needs no runtime storage permission on Android 7+, survives reboots,
and is removed on uninstall. This is deliberate: it keeps the app inside scoped storage rules.

---

## YouTube compliance

- Playback is always the **official YouTube IFrame Player API** (`react-native-youtube-iframe`,
  `useLocalHTML` so no third-party page is loaded).
- Player chrome is never hidden; `controls=1`, `rel=0`, `playsinline=1`.
- No download, extraction, conversion, audio separation or ad bypass exists anywhere in the code.
- Audio pauses when the app leaves the foreground (`AppState` listener + `setYouTubePlaying(false)`).
- Ads, playback restrictions and uploader embed restrictions are respected.
- Title, channel and a link back to the YouTube watch page are always displayed.
- `youtubePlayback.ts` centralises the policy and is unit tested.

---

## Data model

SQLite (`ajstudio.db`, created by `src/services/db/schema.ts`, `user_version` migrations):

| Table | Purpose |
| --- | --- |
| `tracks` | Cached track metadata (JSON) for favourites, playlists and history |
| `downloads` | One row per download: content key, status, bytes, native path, attempts, error, verified flag |
| `favourites` | Track id + added timestamp |
| `playlists` | Playlist id, name, description, timestamps |
| `playlist_tracks` | Ordered membership (playlist, track, position) |
| `recent_plays` | Recently played, capped at 60 |
| `search_history` | Last 30 queries |
| `settings` | Reserved for future server-side settings (user settings currently use AsyncStorage) |

---

## Project structure

```
aj-studio/
├── App.tsx                      # providers + root navigator
├── index.js                     # registers the Track Player service
├── android/                     # Android project (manifest, gradle, adaptive icon)
├── src/
│   ├── app/                     # contexts, tab bar, navigation, toasts, track actions
│   ├── components/              # TrackRow, TrackList, UI primitives, icons, artwork, sheets
│   ├── config/                  # env.ts (API keys)
│   ├── hooks/                   # useDebouncedValue
│   ├── screens/                 # Home, Discover, Search, Downloads, Library, Playlist,
│   │                            # Player, Settings, Storage
│   ├── services/
│   │   ├── catalogs/            # jamendo, fma, internet archive, ccmixter, openverse
│   │   ├── db/                  # op-sqlite adapter, schema, SQL stores
│   │   ├── downloads/           # download engine, HTTP Range transport, storage paths
│   │   ├── library/             # playlist/favourite/recent rules
│   │   ├── player/              # Track Player setup + background service
│   │   ├── search/              # unified search, genre mapping
│   │   ├── settings/            # AsyncStorage-backed settings
│   │   └── youtube/             # Data API client, playback policy, suggestions
│   ├── theme/                   # colours, spacing, radius, typography, source metadata
│   ├── types/                   # music, download, library types
│   └── utils/                   # format, audio formats, base64, ids
├── __tests__/                   # 63 unit tests
├── scripts/generate-assets.js   # generates the bundled fallback cover
└── .env.example
```

---

## Known limitations

- **No iOS build.** The source is React Native, but the deliverable targets Android; iOS was not
  configured or tested.
- **Native runtime not verified in this sandbox** (no Android SDK/device). See the testing section.
- **FMA API shape** — the parser accepts the documented `track_*` fields and several aliases, but the
  FMA API has changed over time. If FMA returns an unexpected shape, results are skipped rather than
  fabricated. Add `FMA_API_KEY` and verify against the live API before shipping.
- **ccMixter API** is best-effort: the parser handles `children`, `results`, `items` and bare arrays,
  and only offers downloads when a licence URL is present.
- **YouTube suggestions** use the public `suggestqueries.google.com` endpoint (no key). If it is
  unavailable, the app falls back to local search history.
- **No server-side proxy implementation** — only `AJ_PROXY_URL` support.
- **Downloads are JS-driven.** A long download continues while the app process lives; if Android
  kills the process, the job is resumed from the partial byte when the app reopens. There is no
  foreground service for transfers.
- **Artwork is not cached to disk.** Downloaded audio plays fully offline; remote artwork falls back
  to a bundled cover when offline.
- **No Chromecast, lyrics, sleep timer, account sync, or MediaStore export.**
- **Download speed/ETA** is not displayed (only bytes and percentage).
- **No automated UI/E2E tests** (Detox/Maestro) yet.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Add YOUTUBE_API_KEY to .env` | Copy `.env.example` to `.env`, add the key, restart Metro and rebuild (`npm run android`). `.env` is read at build time. |
| YouTube search returns 403 | The key is restricted incorrectly or the API is not enabled. Check the Android package + SHA-1 restriction, or use `AJ_PROXY_URL`. |
| `Failed to install op-sqlite` / JSI error | Use an on-device debugger; Chrome remote debugging does not support JSI. |
| Gradle cannot find NDK | `sdkmanager "ndk;26.1.10909125" "cmake;3.22.1"` |
| A native library fails on New Architecture | Set `newArchEnabled=false` in `android/gradle.properties`, clean and rebuild. |
| Download fails with “Not a recognised audio container” | The catalogue returned an HTML/error page or a truncated file. The file is deleted; retry or report the source URL. |
| Downloads stop when the app is closed | JS-driven transfers need the process alive. Reopen the app and tap resume — it continues from the partial byte. |
| Notification has no controls | Grant the notification permission (Android 13+) and ensure a downloaded track is playing. |

---

## Legal

- **YouTube**: subject to the
  [YouTube API Services Terms of Service](https://developers.google.com/youtube/terms/api-services-terms-of-service)
  and the [YouTube API Developer Policies](https://developers.google.com/youtube/terms/developer-policies).
  AJ STUDIO does not download, separate, modify or re-host YouTube content.
- **Catalogues**: Jamendo, Free Music Archive, Internet Archive, ccMixter and Openverse content is
  downloaded only when the source exposes a download URL and a licence. The licence and required
  attribution are shown before every download and stored with the local file metadata.
- **Your responsibility**: verify the licence of each track before redistributing downloaded files.
  Keep the attribution text that AJ STUDIO displays.

---

Built for **AJ STUDIO** — Discover. Listen. Download. Anywhere.
