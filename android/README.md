# AJ MOVIE AI — native Android app

Floating AI subtitle assistant for Android: a draggable bubble that sits on top of any player,
listens to the film, and draws live captions — original or translated — over the video. It also
ships a built-in player with a subtitle engine and a subtitle library, because the whole point is
watching something in a language you do not speak.

```
┌──────────────────────────────────────────────────────────────────────────┐
│  Any player (YouTube, Netflix, VLC, a local file, a stream)              │
│         │ audio                                                          │
│         ▼                                                                │
│  FloatingAssistantService  (foreground service, overlay window)          │
│    ├── AudioCaptureEngine  → microphone  or  internal playback (Android  │
│    │                          10+, MediaProjection + AudioPlaybackCapture)│
│    ├── SttProvider         → DeviceStt (Android SpeechRecognizer)        │
│    │                       → CloudStt  (OpenAI-compatible /audio/…)      │
│    ├── TextPolish          → sentence assembly, dedupe, partial merges   │
│    ├── LanguageDetector    → script + stop-word scoring                  │
│    ├── TranslationService  → MyMemory · LibreTranslate · OpenAI-compat · │
│    │                          offline glossary fallback                  │
│    └── SubtitleCanvas      → styled overlay captions (tap a word)        │
└──────────────────────────────────────────────────────────────────────────┘
```

* **Fully free default path** — no account, no subscription, no licence key: the on-device
  Android speech recogniser plus the free MyMemory translation API.
* **Paid paths are optional and clearly labelled** — a cloud transcription key is needed only
  for *internal* (in-app) audio capture, and an LLM key only if you choose that translation
  provider.
* **No web wrapper** — this is a real Android app: a `Service` with `TYPE_APPLICATION_OVERLAY`
  windows, `AudioRecord`/`AudioPlaybackCapture`, `MediaProjection`, `MediaPlayer`, `Canvas`
  drawing, `SharedPreferences` + `AndroidKeyStore`. There is no WebView and no HTML in the app.

## Install

| Artifact | Where | Notes |
| --- | --- | --- |
| **Release APK 1.0.1 (R8-minified, signed)** | [`artifacts/aj-movie-ai-1.0.1-release.apk`](artifacts/aj-movie-ai-1.0.1-release.apk) · [Google Drive](https://drive.google.com/file/d/1yzKWOsaaQdKiKukpBd8scrZ6X8tzQj3R/view) · [GitHub release](https://github.com/AJBOI-HUB/rea/releases/tag/aj-movie-ai-v1.0.1) | Install this one. 222,487 bytes. |
| Debug APK 1.0.1 (unminified, debuggable) | [`artifacts/aj-movie-ai-1.0.1-debug.apk`](artifacts/aj-movie-ai-1.0.1-debug.apk) · [Google Drive](https://drive.google.com/file/d/1i5N8QUqhhR4tB5TrChDng8jJDK0WfBDI/view) | For `adb logcat` debugging. 1,086,942 bytes. |

Direct Drive downloads:

* release — <https://drive.google.com/uc?export=download&id=1yzKWOsaaQdKiKukpBd8scrZ6X8tzQj3R>
* debug — <https://drive.google.com/uc?export=download&id=1i5N8QUqhhR4tB5TrChDng8jJDK0WfBDI>

SHA-256 — release `4f704fe97034a00a65d3590cc4dcad322af45ecfdb46b745cbd2e99ab0366382`,
debug `5e49cdaf90784f86cd1860f737ef070b90c04ff6d8ffeaff43efb7554af67a15`.

### Prove captions work in ten seconds (no microphone)

After installing: **Home → “Test captions on screen”** (or *Diagnostics → Caption overlay
self-test*). Four captions are drawn through the real overlay window, style and translator over
whatever app you switch to. If they appear, the renderer, permissions and overlay are fine and any
remaining problem is the speech engine — the app then tells you which one (microphone silent,
model missing, provider refused).

### What changed in 1.0.1

* **Fixed:** language auto-detect (on by default) mislabelled short French/Spanish/German
  sentences — French was labelled English and Spanish Portuguese, so translations were requested
  with the wrong language pair and foreign dialogue stayed untranslated. The detector now splits
  hyphenated/elided words, weighs diacritics, and breaks ties deterministically (hint first,
  then a fixed priority order) instead of depending on hash-map order.
* **Added:** on-device caption self-test (Home, Diagnostics, and the floating panel).
* **Added:** silent-microphone watchdog — 7 s of silence while captioning now produces an
  actionable message instead of a silent no-op.
* **Fixed:** a recogniser that stops sending partial results no longer leaves a frozen
  hypothesis on screen (partials expire after 2.6 s).
* **Fixed:** on Android 14, if the OS refuses the `microphone` foreground-service type for a
  background start, the app says so and stops instead of running a session that can only capture
  silence.

```bash
adb install -r android/artifacts/aj-movie-ai-1.0.0-release.apk
```

Or copy the APK to the phone and open it (you must allow "install unknown apps" for the file
manager). Android 8.0 (API 26) or newer is required; Android 10+ is recommended for internal
audio capture.

The release APK is signed with a project keystore (`android/keystore/aj-release.jks`, alias
`ajmovieai`). That keystore is **not** in the repository — see [BUILD.md](docs/BUILD.md) if you
intend to publish updates.

## First run (5 steps)

1. **Permissions** — grant *Display over other apps* (this is what makes the floating assistant
   possible) and *Microphone*. Notifications are optional but recommended so the service is not
   killed in the background.
2. **Languages** — pick the spoken language (or leave *Auto-detect*) and the subtitle language.
3. **Audio source** — *Microphone* (works with every app, no extra setup) or *Internal audio*
   (captures what the phone plays; needs screen-capture consent and a cloud transcription key,
   see [LIMITATIONS.md](docs/LIMITATIONS.md)).
4. **Start the floating assistant** — a bubble appears; drag it anywhere, tap it for the panel,
   **long-press it to toggle captions**.
5. **Play a video** in any app. Captions appear over it, and the bubble glows while the engine
   is listening.

## What is in the app

| Screen | What it does |
| --- | --- |
| Home | Engine status, start/stop, session stats, recent videos, quick actions |
| Floating setup | Overlay permission, bubble behaviour, panel size, live preview |
| Languages | Source language (with auto-detect), subtitle target, swap, quick pairs |
| Subtitle style | Font size, weight, colour, outline/shadow, background, position, presets |
| Models | Real `checkRecognitionSupport()` query for the selected language, on-device model install/download, engine choice |
| Player | `MediaPlayer` + `SurfaceView`, SRT/VTT loading, per-cue translate-all, sync offset, speed, resume, SRT export |
| Subtitle library | Import SRT/VTT, saved live sessions, per-entry preview, rename/delete/share, storage usage |
| Transcript | Live transcript of the current session, copy, save to library, export |
| Providers | Translation provider + API keys (Keystore-encrypted), base URLs, models, test connection |
| Diagnostics | Permissions matrix, audio/engine self-test, log viewer, crash reports, export diagnostics |
| Settings | Delay, screen-off pause, battery saver, transcript size, reset |

## Documentation

| File | Contents |
| --- | --- |
| [docs/BUILD.md](docs/BUILD.md) | Build instructions (script build **and** Gradle/Android Studio), signing, verification |
| [docs/TESTING.md](docs/TESTING.md) | Test report: what was run, results, and what could not be tested without a device |
| [docs/LANGUAGES.md](docs/LANGUAGES.md) | Supported language list (81 languages) with on-device recognition flags |
| [docs/PERMISSIONS.md](docs/PERMISSIONS.md) | Every permission, why it exists, what happens if you deny it |
| [docs/LIMITATIONS.md](docs/LIMITATIONS.md) | Known limitations, including DRM-protected apps and the on-device recogniser |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Module map, data flow, extension points (swap STT/translation providers) |

## Repository layout

```
android/
├── app/
│   ├── AndroidManifest.xml            # package, permissions, components, <queries>
│   ├── res/                           # strings, colours, themes, launcher icons
│   ├── proguard-rules.pro             # R8 keep rules (components, enums, AI providers)
│   └── src/main/kotlin/ai/ajmovie/assistant/
│       ├── app/       AjApp · SessionController · CrashHandler
│       ├── core/      Prefs · Models · SubtitleFormats · TextPolish · LanguageCatalog
│       │              LanguageDetector · Glossary · SubtitleLibraryStore · Exporter
│       │              ALog · SecureStore
│       ├── ai/        SttProvider · DeviceStt · CloudStt · Translators
│       │              TranslationService · Dictionary
│       ├── capture/   AudioCaptureEngine · WavEncoder · ProjectionConsentActivity
│       ├── net/       Http
│       ├── overlay/   FloatingAssistantService · SubtitleWindow · SubtitleCanvas
│       │              AssistantPanel · BubbleView · OverlayPermission · NotificationHelper
│       ├── player/    PlayerActivity
│       └── ui/        Ui · Parts · MainActivity · WordLookup · LibraryPicker · screens/
├── scripts/           build-android.sh · run-tests.sh · verify-apk.py
├── tests/src/         JvmTests.kt (88 assertions on the caption logic)
├── artifacts/         the built APKs
└── docs/              build, testing, languages, permissions, limitations, architecture
```

## Privacy in one paragraph

There is no backend service, no analytics and no account. Audio and text stay on the device
unless you pick a cloud engine: *Microphone + Device STT* never leaves the phone. Translation with
MyMemory sends only the caption text to `api.mymemory.translated.net`; LibreTranslate and
OpenAI-compatible endpoints go wherever you point them. API keys are encrypted with an
`AndroidKeyStore` key and stored on the device only. `android:allowBackup="false"` keeps them out
of cloud backups.

## Licence / third-party

App code: yours to use as you wish within this repository. Third-party services keep their own
terms — MyMemory (free tier, rate-limited), LibreTranslate (self-hostable, AGPL), OpenAI-compatible
endpoints (paid), and the Google speech recogniser that ships with Android.
