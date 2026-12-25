# Architecture

Native Android, framework-only UI (no AndroidX, no Compose, no WebView), ~9.1k lines of Kotlin in
48 files. Everything is drawn with `View`/`Canvas` so the APK carries no UI dependency at all.

## Layers

```
app/
  AjApp                 Application: installs CrashHandler, initialises Prefs, one-shot housekeeping
  SessionController     the caption session state machine (single instance, listener fan-out)
  CrashHandler          uncaught-exception capture to disk + in-app crash list

core/                   pure logic, no UI, no Android UI classes
  Models                SubtitleCue, SubtitleStyle, EngineStatus, AudioSource, EngineMode, RecentVideo
  Prefs                 all persisted settings (SharedPreferences) + JSON codecs
  SecureStore           API keys, AES/GCM via AndroidKeyStore
  SubtitleFormats       SRT/VTT parse, serialise, cueAt(), shift()
  TextPolish            sentence assembly, dedupe, partial merge, chunking, duration estimate
  LanguageCatalog       81-language registry (BCP-47 ↔ ISO-639-1, STT/translate flags, script)
  LanguageDetector      script scoring + stop-word voting → BCP-47 + confidence
  Glossary              offline word/sentence translation + definitions
  SubtitleLibraryStore  the subtitle library (files under filesDir + index)
  Exporter              MediaStore.Downloads on API 29+, app-external dir below that
  ALog                  ring-buffer logger (Diagnostics reads it)

ai/                     provider layer — everything swappable
  SttProvider           interface: start(SttConfig) / stop() / callbacks
  DeviceStt             Android SpeechRecognizer (partial results, silence-driven restart,
                        Android 13 recognition-support query, model download)
  CloudStt              WAV segments → OpenAI-compatible /v1/audio/transcriptions
  Translators           Translator interface + MyMemory / LibreTranslate / OpenAI / glossary
  TranslationService    provider chain, LRU cache, dedupe, Executor lifecycle
  Dictionary            word lookup: offline glossary → provider → definition

capture/
  AudioCaptureEngine    16 kHz mono PCM16 AudioRecord; MIC (VOICE_RECOGNITION) or INTERNAL
                        (MediaProjection + AudioPlaybackCapture, API 29+); RMS level metering,
                        silence-based segmentation, 20 ms frames
  WavEncoder            RIFF/WAVE framing for cloud providers + RMS helper
  ProjectionConsentActivity  transparent trampoline that shows the MediaProjection dialog
                             from a service (allowed because the app holds overlay access)

overlay/
  FloatingAssistantService  foreground service, window manager, lifecycle, actions
  SubtitleWindow        the caption overlay window (drag, position, style application)
  SubtitleCanvas        outline+fill StaticLayout renderer, bidi-aware, tap-to-lookup
  AssistantPanel        the expanded control panel (engine, source, languages, live level)
  BubbleView            the draggable bubble with an activity ring
  OverlayPermission     canDraw() + the settings intent
  NotificationHelper    channel, ongoing notification, actions

player/PlayerActivity   MediaPlayer + SurfaceView + SubtitleCanvas overlay, cue loading,
                        translate-all, sync offset, speed, resume, SRT export

ui/                     framework-only design system
  Ui                    tokens (colours, spacing, type), widgets, FlowLayout, LevelMeter, dialogs
  Parts                 composite widgets (page, hero, badge, keyValue, emptyState, switches …)
  MainActivity          bottom-navigation shell + route table + permission re-checks
  screens/*             onboarding, home, floating setup, languages, style, models, library,
                        transcript, providers, diagnostics, settings
  WordLookup            tap-a-word: dialog with dictionary + translation
  LibraryPicker         reusable "pick a saved subtitle" dialog
```

## Caption session data flow

```
AudioCaptureEngine.readLoop  (background thread, 20 ms frames)
   │  level → EngineStatus.level → panel LevelMeter (30 Hz max)
   │  silence detection closes a segment
   ▼
SttProvider
   ├── DeviceStt: SpeechRecognizer partials → onPartial(text)  → live caption line
   └── CloudStt : WAV POST → onFinal(text)
   ▼
SessionController (sttCallback + final-assembly)
   │  TextPolish.mergePartial / tidySentence / collapseRepetition
   │  LanguageDetector.detect (auto-detect mode) → updates Prefs.sourceLang
   │  TranslationService.translate() (only if target ≠ source)
   ▼
SubtitleCue(startMs, endMs, text, translation)
   ├── SubtitleWindow.showCue → SubtitleCanvas (overlay)      [service path]
   ├── PlayerActivity ticker → SubtitleFormats.cueAt → canvas  [player path]
   └── session transcript (Transcript screen, save to library, SRT export)
```

`SessionController` is the single source of truth: one instance, `EngineStatus` publishes
{engine, source, running, listening, level, language, partial text, cue count, error}. The
service, the panel, the Home screen and the notification all subscribe to it, so the UI cannot
drift from the engine state.

## Extension points (modular providers)

| To add… | Implement | Register |
| --- | --- | --- |
| a transcription service | `ai.SttProvider` (`start/stop`, call `listener.onPartial/onFinal/onError`) | `SessionController.start()` branch |
| a translator | `ai.Translators.Translator` (`translateBlocking`, `name`, `isConfigured`) | `TranslatorFactory.create()` |
| a subtitle format | a parser in `core.SubtitleFormats.parse()` + serialiser | `toSrt`/`toVtt` switch |
| a language | one line in `core.LanguageCatalog.all` | automatic everywhere |

Providers receive the user's key through `SecureStore`, never through `Prefs`, and are constructed
per session so shutdown releases sockets and executors.

## Threading

* Main thread owns windows, views and `EngineStatus` fan-out (posted, never called inline from a
  worker).
* `AudioCaptureEngine` uses one reader thread; `CloudStt`/`TranslationService` use bounded
  executors with a single worker; the player uses one `aj-player` thread for I/O.
* Every provider call is cancellable and guarded so a key-less or offline configuration produces
  an `EngineStatus.error` string instead of a crash.

## Persistence

| Data | Where |
| --- | --- |
| Settings, style, presets, recent videos | `SharedPreferences` (JSON blobs for structured values) |
| API keys | `AndroidKeyStore` AES/GCM ciphertext in `SharedPreferences` (`SecureStore`) |
| Subtitle library | `filesDir/subtitles/library_index.json` + one cues file per entry |
| Transcripts, crash logs, diagnostics export | `filesDir` (+ user-triggered export to Downloads) |
| Backups | disabled (`allowBackup=false`) so keys never leave the device |

## Why framework-only UI

The build targets minimal, reproducible APKs: no AndroidX means no resolution of transitive
dependencies, so `scripts/build-android.sh` can compile the whole app with `kotlinc` + `aapt2` +
`d8/r8` and produce a 212 KB APK. `Ui.kt` provides the design system (tokens, `MaterialCard`-like
surfaces, switches, sliders, chips via `FlowLayout`, level meter) so screens read like normal
declarative code while staying dependency-free.
