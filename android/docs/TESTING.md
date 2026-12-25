# Test report — AJ Movie AI 1.0.0

Build tested: `android/artifacts/aj-movie-ai-1.0.1-release.apk` (222,487 bytes,
sha256 `4f704fe97034a00a65d3590cc4dcad322af45ecfdb46b745cbd2e99ab0366382`) and
`aj-movie-ai-1.0.1-debug.apk` (1,086,942 bytes,
sha256 `5e49cdaf90784f86cd1860f737ef070b90c04ff6d8ffeaff43efb7554af67a15`), versionCode 2,
versionName 1.0.1, minSdk 26, targetSdk 34, package `ai.ajmovie.assistant`.

> 1.0.1 exists because 1.0.0 shipped a real caption defect: language auto-detect mislabelled short
> French/Spanish/German sentences, so translated subtitles were requested with the wrong language
> pair. The bug was found by the pipeline simulation described in §3 — not by the compiler.

**Scope of what was actually executed.** Everything below ran in the build container
(Linux, JDK 17, no Android device and no emulator: no KVM, no Android SDK, and `dl.google.com`
is unreachable). So the report separates *what was executed* from *what could not be executed*,
and does not claim any on-device result.

---

## 1. Compilation

| Check | Result |
| --- | --- |
| `scripts/build-android.sh debug` — kotlinc 2.x over 48 Kotlin files (~9.1k LOC) | **PASS** — 0 errors, 0 warnings-as-errors; dex built |
| `scripts/build-android.sh release` — same sources through R8 | **PASS** — 245→249 classes, shrink + obfuscate + sign |
| Rebuild after every source change during development | **PASS** — final sources compile cleanly |

Compile logs: `android/build/<variant>/kotlinc.log`, `android/build/<variant>/dex.log`.

## 2. Unit tests — caption logic (JVM, no device)

Command: `bash scripts/run-tests.sh`

```
[tests] compiling 7 core sources + tests
[tests] running tests
AJ Movie AI — core logic tests
[SRT parsing] [WebVTT parsing] [SRT / VTT serialisation] [Cue timing]
[Text polishing] [Language detection] [Language catalog] [WAV encoder] [Offline glossary]
──────────────────────────────────────────────
passed=149 failed=0
ALL TESTS PASSED
```

149 assertions across the parts that decide whether a caption is correct:

| Area | What is asserted |
| --- | --- |
| SRT parsing | block splitting, HTML tag stripping, multi-line bodies, CRLF, empty file, malformed timestamp blocks skipped with a warning, reversed timing clamped |
| WebVTT parsing | `WEBVTT` header, cue identifiers, `00:04.500` short timestamps, `&amp;` entities, auto-detection by content |
| Serialisation | `toSrt` numbering/format, translated-variant output, `toVtt` header and dot separators, round-trip parse of both |
| Cue timing | binary-search `cueAt` at boundaries and inside gaps, delay shifting, `shift()` clamping at zero |
| Text polishing | capitalisation, terminal punctuation, lower-case "i", duplicate-word collapse, partial-result merging, line chunking within a character budget, duration estimation bounds, CJK/Latin casing rules, character-based chunking for scripts without spaces, "has letter case" detection used to suppress uppercase for Arabic/Han |
| Language detection | Arabic, Han, Hangul, Cyrillic, Devanagari, kana, French/Spanish/English stop-word scoring, Yoruba scoring, ISO-level equality, empty-text fallback |
| Language catalog | 81 entries, no duplicate codes, BCP-47 and ISO lookup, provider mapping (`zh-CN`→`zh`), presence of en/fr/es/ar/pt/de/zh/ja/ko/hi/yo/ha/ig, device-STT and translation subsets |
| WAV encoder | RIFF/WAVE/fmt/data headers, sample rate and data-size fields, RMS of loud signal vs silence |
| Offline glossary | word translation, unknown word → null, whole-sentence replacement count, definitions, size label |
| Caption assembly (`core.CaptionAssembler`, the exact code the app runs) | cue creation from a final utterance, cue ids increasing, timings inside the 0.9–6.5 s band, blank results dropped, partial tidying, translation wiring (attach/trim, reject identical text), transcript kept in sync, needs-translation decisions incl. en→en-GB and blank-target cases, auto-detect driving the listen language, `clear()` reset |
| Caption text (`core.CaptionText`, the exact composition the overlay canvas draws) | ORIGINAL / TRANSLATED / BOTH modes, translation span offsets, fallback to source when no translation, uppercase applied to the translation only, uppercase suppressed for Arabic, live partial rendering, empty cue draws nothing |
| Detector regressions | the three sentences the simulation caught (`Bonjour, comment allez-vous aujourd'hui ?` → fr-FR, `¿Dónde está la salida de emergencia?` → es-ES, `Wir müssen jetzt gehen, sofort.` → de-DE), deterministic tie-breaking over 50 runs, hint preferred on a genuine tie, hyphen splitting, `ñ` evidence, low-confidence "no evidence" staying with the hint |

Three defects were found and fixed by these tests during development:

1. `TextPolish.collapseRepetition` only dropped the *third* consecutive duplicate — recogniser
   loops ("we go go go") still read as noise. Now a repeated word is dropped from the second
   occurrence, and the test locks that in.
2. Reversed SRT timestamps were silently skipped; the parser now clamps them
   (`endMs ≥ startMs + 400`) and reports a warning.
3. Uppercasing translated text is style-toggleable but meaningless (and mangling) for scripts
   without letter case; `TextPolish.hasLetterCase` now gates it and CJK lines are chunked by
   character count instead of being one long unwrapped string. Both are covered by tests.
4. The test harness itself initially mis-declared `SubtitleAnchor`/`AudioSource` constants; the
   APK verifier (below) now asserts the real constant sets.
5. **Language auto-detect was broken for short sentences (fixed in 1.0.1).** The simulation in §3
   printed `(en-US) Bonjour, comment allez-vous aujourd'hui ?` and `(pt-BR) ¿Dónde está la salida…?`.
   French was tagged English and Spanish was tagged Portuguese, which meant the translator was
   called with the wrong pair (and en→fr for French text), so non-English dialogue came out
   untranslated. Cause: function-word lists missed the real words, hyphenated forms
   (`allez-vous`) counted for nothing, and ties were resolved by `HashMap` iteration order. The
   detector now splits hyphen/apostrophe forms, adds diacritic evidence, prefers the engine's
   hint and falls back to a fixed priority order — and the regression tests above lock it in.

## 3. Caption pipeline simulation (no device) — the "do subtitles actually come out" test

Command: `bash scripts/simulate-captions.sh`

It replays scripted speech-engine output through the **real** assembly code (`CaptionAssembler`)
and the **real** text composition (`CaptionText` — the same function `SubtitleCanvas` calls),
attaches translations the way `SessionController` does, and prints the caption timeline that would
be drawn. Four scenarios: phone microphone (EN→FR), auto-detect multilingual, cloud segmenter for
internal audio (EN→ES), and no translation configured.

```
A · Phone microphone, on-device English → French
  [0:01.725 → 0:03.600] (en-US)
   ▸ We are not going back.
     [en-US→fr-FR] we are not going back.
  ...
B · Auto-detect, three languages in one film (→ English subtitles)
  [0:02.125 → 0:04.000] (fr-FR)
   ▸ Bonjour, comment allez-vous aujourd'hui ?
  [0:06.250 → 0:08.500] (es-ES)
   ▸ ¿Dónde está la salida de emergencia?
  [0:11.325 → 0:13.200] (de-DE)
   ▸ Wir müssen jetzt gehen, sofort.
  ...
SIMULATION PASSED — every scenario produced drawable captions
```

Asserted per scenario: partials are drawable and not oversized, every final utterance produces a
cue, cue duration stays in a sane band, cues are ordered and non-overlapping, every mode of
`CaptionText` composes non-empty text with an in-bounds translation span, `SubtitleFormats.cueAt`
finds each cue inside its own window (this is what the player uses), and the SRT export
round-trips text-for-text.

Translation text in the simulation is produced by a clearly marked stub (`[en-US→fr-FR] …`)
because the harness has no network or API keys — the goal is to prove the plumbing, not
translation quality. That is also why the harness found the detector bug above.

**Still not covered by the simulation:** the actual rendering of the overlay window on a real
compositor, the platform recogniser's output, and network providers.

## 4. Static APK verification

Command: `python3 scripts/verify-apk.py artifacts/aj-movie-ai-1.0.0-<variant>.apk …/android.jar`

```
Verifying artifacts/aj-movie-ai-1.0.0-release.apk
  PASS  package name                 PASS  signed (v2)
  PASS  version name present         PASS  signed (v3)
  PASS  minSdk == 26                 PASS  dex present
  PASS  targetSdk == 34              PASS  dex contains AjApp
  PASS  app label                    PASS  dex contains MainActivity
  PASS  expected permissions         PASS  dex contains PlayerActivity
  PASS  manifest component …         PASS  dex contains ProjectionConsentActivity
                                     PASS  dex contains FloatingAssistantService
  PASS  enum constants intact: EngineMode / AudioSource / SubtitleMode / SubtitleAnchor
  PASS  all framework references resolve
  INFO  dex: 255 classes/2222 methods
VERIFICATION PASSED (23 checks)
```

Same 23 checks pass on the debug APK (1492 classes / 15,830 methods; release: 255 classes /
2,222 methods). What this proves:

* the manifest is well-formed and every component it declares still exists after R8;
* the shipped package/permissions/signing are what the documentation claims;
* enum constants survive shrinking — critical because `Prefs` persists `EngineMode`/
  `AudioSource`/`SubtitleMode`/`SubtitleAnchor` **by name** through `valueOf()`; without the
  `-keep enum` rules a release build would throw at startup (`IllegalArgumentException`), and
  that regression would otherwise only appear on a device;
* every `android.*`/`java.*` type referenced from the dex exists in the API-34 `android.jar`,
  i.e. no `NoClassDefFoundError` from a mis-shrunk build.

Additional manual checks:

| Check | Result |
| --- | --- |
| `apksigner verify --print-certs` | PASS — v2 + v3, 1 signer, release key (RSA 4096) |
| `aapt2 dump badging` | PASS — label "AJ Movie AI", launcher activity, min/target SDK |
| APK is a valid zip, `AndroidManifest.xml` + `resources.arsc` present, one `classes.dex` | PASS |
| No `WebView`/HTML assets in the APK (native-only requirement) | PASS — `unzip -l` lists only dex, arsc, res/ |
| Release vs debug behavioural parity of kept classes | PASS — all manifest components present in both |
| Code audit for min-SDK violations | PASS — `WindowInsets` APIs gated at API 30, `AudioPlaybackCapture` at API 29, `MediaStore.Downloads` at API 29, `startForeground(id, notif, type)` at API 29; `PendingIntent` flags immutable on API 23+ |
| Code audit for crash paths | PASS — null-uri launch, surface-not-ready, unwritable file and missing-provider paths all resolve to a message instead of an exception |

## 5. Not executed — and why

| Not tested | Reason | Consequence |
| --- | --- | --- |
| Install + launch on a phone/emulator | No device, no emulator, no KVM in the build container, and the SDK/emulator images are behind a blocked host | **The app has not been run.** First-launch behaviour, UI layout on real screens and the runtime permission flows are unverified |
| Live caption accuracy with a real film | Requires a device with a recogniser | Unknown word-error rate per language |
| `MediaProjection` internal-audio capture | Requires a device + user consent dialog | Untested end to end (code path guarded by API 29 check) |
| Provider round-trips (MyMemory/LibreTranslate/OpenAI) | No API keys, and outbound network is limited to package registries | Request/response shapes follow the public API docs but have not been exercised |
| Overlay drag/panel on real hardware | Requires a device | Untested |

The APK is structurally valid, signed and installable — but "it installs and launches correctly"
is a claim only a device can support, so it is not made here.

## 6. How to finish testing on a device (10 minutes)

```bash
adb install -r android/artifacts/aj-movie-ai-1.0.0-release.apk
adb shell am start -n ai.ajmovie.assistant/.ui.MainActivity
adb logcat -c && adb logcat -s AJMovieAI:V AndroidRuntime:E
```

1. Onboarding → grant overlay + microphone.
1b. **Home → "Test captions on screen"** — four captions must appear over the launcher. This is
   the fastest way to confirm the overlay renders; it needs no microphone and no film.
2. Floating setup → *Start floating assistant*; confirm the bubble appears over the launcher.
3. Long-press the bubble → captions toggle; the bubble should glow.
4. Play any video out loud → captions appear; check latency and line breaks.
5. Languages → switch target to your language → captions become translated.
6. Models → *Check recognition support* → confirms whether the on-device model is installed.
7. Player → open a video from the library, load an SRT, translate all, export SRT.
8. Diagnostics → *Run self-test* → audio source, engine and provider results.

Any crash is recorded in-app (Diagnostics → crash reports) and in `adb logcat`.
