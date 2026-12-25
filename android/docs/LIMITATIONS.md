# Known limitations

Written to be read before filing a bug: several of these are Android platform limits that no app
can work around, and the app tells you the same thing in context instead of failing silently.

## 1. DRM-protected playback cannot be captured (platform restriction)

Netflix, Disney+, Prime Video, Spotify and most streaming apps play through a protected output.
Android's `AudioPlaybackCapture` API explicitly excludes:
* apps that set `allowAudioPlaybackCapture = false` (all the major streaming apps do),
* any audio marked `AudioAttributes.USAGE_UNKNOWN`/`USAGE_VOICE_COMMUNICATION` with a protected
  flag, and
* DRM/cinema-mode output in general.

AJ Movie AI never tries to defeat this. There is no root hook, no virtual audio device, no
"record internal audio" trick that bypasses the platform: `CAPTURE_AUDIO_OUTPUT` is a privileged
signature permission and is not requested (it would be ignored anyway).

What you get instead: when internal capture yields silence, the overlay says so and points at the
alternatives — (a) play the same title from your own file or a non-DRM source in the built-in
player, (b) use the microphone source with the phone's speaker, (c) use the service's own
subtitles with the app's translator. The built-in player exists precisely so you always have a
path that works.

## 2. On-device recognition depends on the phone, not on this app

Android's `SpeechRecognizer` is part of the system. Consequences:
* Some languages are simply not available on some devices. The **Models** screen asks the platform
  (`checkRecognitionSupport`) and reports the truth: *supported*, *needs download* (with a button
  that triggers the system download) or *not supported*.
* On phones without Google speech services (some AOSP ROMs), the recogniser may be missing
  entirely; the app then suggests a cloud engine.
* The on-device recogniser is optimised for dictation: proper nouns, heavy accents, overlapping
  dialogue and background music reduce accuracy. Quality is reported honestly in the UI, never
  hidden behind a "supported" badge.

## 3. Internal audio requires a cloud transcription provider

`AudioRecord` (with playback capture) gives you raw PCM. Android's public `SpeechRecognizer` API
can only consume audio from the system microphone — there is no API to hand it a PCM stream. So:

* **Microphone source → on-device recognition** works with no key, free, offline.
* **Internal audio → cloud transcription** works with an OpenAI-compatible
  `/v1/audio/transcriptions` endpoint (self-hosted faster-whisper is free if you run it; hosted
  ones are paid). The app labels this clearly in *Providers* and refuses to start the internal
  engine without a configured endpoint rather than capturing audio it cannot transcribe.

## 4. No on-device speaker diarisation

Captions do not label who said what. The data model has a `speaker` field for future engines, but
neither the Android recogniser nor the built-in cloud adapters return diarisation.

## 5. Latency and accuracy budget

Live captioning is a pipeline: capture → segment (0.4–6 s depending on silence detection) →
recognise → translate → draw. On a mid-range phone expect roughly 0.6–2 s behind the dialogue for
the microphone path, more with translation enabled or a slow network. The app shows a delay
compensation slider (±3 s) instead of pretending it is real-time.

## 6. Translation quality and rate limits

* **MyMemory** (default, free, no key) is limited to roughly 5,000 characters/day per IP without
  an email, more with one; long films will hit the limit. The app reports failures per caption
  instead of silently showing the original.
* **LibreTranslate** needs a self-hosted or public instance URL; public instances are slow.
* **OpenAI-compatible** providers are paid and need a key.
* **Offline glossary** only covers a few hundred common words — good for a demo, not a film.
* Captions are translated one cue at a time (no context window), so idioms and pronouns that span
  sentences can be mistranslated. This is a deliberate trade-off for latency.

## 7. Player

* Uses the platform `MediaPlayer`: codecs depend on the device (H.264/AAC universal; HEVC, AV1,
  AC-3, DTS and subtitle tracks inside MKV vary). If a file will not open, the player says so; it
  does not silently fail.
* Embedded subtitle tracks are not rasterised (MediaPlayer has no public API to extract subtitle
  samples) — external SRT/VTT files are used instead.
* Subtitle files must be SRT or WebVTT; ASS/SSA styling is parsed only as plain text, and image
  subtitles (PGS/VobSub) are out of scope.
* No casting, no PiP, no playlist/queue.

## 7b. If captions do not appear, this is the order to check

The app now tells you which of these it is, instead of doing nothing:

1. **Run Home → "Test captions on screen".** Four scripted captions are drawn through the real
   overlay renderer. Nothing on screen ⇒ it is the overlay, not the engine: check "Show subtitles"
   is on, that *Display over other apps* is granted, and that you are looking at another app (the
   caption window lives above other apps).
2. **Silent microphone watchdog.** While captioning, if the microphone delivers no energy for
   ~7 s the panel and Diagnostics show: *"Microphone has been silent for 7s…"* with the two usual
   causes (nothing playing / another app holding the microphone / Android blocked a background
   start). This state used to be indistinguishable from a crash.
3. **Android 14 background-start rule.** A microphone foreground service may only be *started*
   while the app is visible. Starting captioning from the floating panel over another app can be
   refused by the OS; the app then says so and stops rather than capturing silence. Reliable
   order: open AJ Movie AI → *Start captions* → switch back to your film. The assistant keeps the
   microphone in the background from there.
4. **Recogniser model.** *Models* queries `checkRecognitionSupport()` for the exact language. If it
   says "not supported", no amount of retrying will help on that phone.
5. **Provider.** Translation failures appear per caption (`Translated N of M · X failed`) and in
   Diagnostics, never as a silent blank second line.

## 8. Overlay behaviour

* Captions are drawn in one overlay window with a maximal ~6.5 s visible hold; a stalled
  recogniser hypothesis expires after 2.6 s so it cannot freeze on screen.
* One caption layer and one panel at a time; the panel is a separate overlay window, so it cannot
  become a real dialog (deliberate: dialogs cannot be shown from a service reliably).
* Some OEM ROMs (MIUI, ColorOS, EMUI, OxygenOS) kill overlay services aggressively. Diagnostics
  offers the battery-optimisation exemption, but only the user can grant it.
* On Android 12+ the overlay cannot draw over the notification shade, the power menu, biometric
  prompts or system permission dialogs — another platform rule.
* The assistant does not capture the screen for OCR: captions come from audio, so burned-in
  subtitles elsewhere on screen are irrelevant to it.

## 9. Not implemented (honest list)

* Word-level highlight/karaoke timing (cue-level only).
* Voice commands — the microphone is used for captions only.
* Multiple simultaneous sessions or multi-window caption layers.
* Cloud sync of the subtitle library (on-device storage only; export to Downloads and share).
* Speech *output* (TTS) — the microphone is occupied while captioning, and reading captions aloud
  over the film was judged undesirable.
* Root/system-level audio capture (`CAPTURE_AUDIO_OUTPUT`), by design (see §1).

## 10. Build/test caveats of this release

The APK in `android/artifacts/` was compiled, shrunk, signed and statically verified in a
container without an Android device (see [TESTING.md](TESTING.md)). It has **not** been run on
hardware in this environment. Bug reports about first-run behaviour are therefore genuinely
useful; `adb logcat -s AJMovieAI:V AndroidRuntime:E` plus Diagnostics → *Export diagnostics* gives
everything needed to act on them.
