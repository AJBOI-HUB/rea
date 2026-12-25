# Supported languages

AJ Movie AI ships an 81-language registry (`core/LanguageCatalog.kt`). Two independent things
matter for a given language, and the app never conflates them:

1. **Speech recognition** — can the engine running on *your* phone transcribe it?
   Nothing in the APK guarantees this. The **Models** screen asks Android directly
   (`SpeechRecognizer.checkRecognitionSupport`) and reports *supported / needs download /
   not supported* for the exact language you selected. If the model is missing you can trigger
   the system download from that screen, and if the device cannot do it at all the app says so
   instead of pretending.
2. **Translation** — can the selected translator produce subtitles in it? The built-in
   providers (MyMemory, LibreTranslate, self-hosted, OpenAI-compatible) handle all but one of
   the 81 languages.

The `on-device` column below is a **hint** of what a Google-certified Android device with
Google's speech services typically supports (61 of 81). It is not a promise: regional ROMs,
AOSP builds without a recogniser, and phones without the language pack will differ — which is
exactly why the Models screen queries the platform at runtime.

## All languages

| Language | BCP-47 | Native name | On-device STT (typical) | Script |
| --- | --- | --- | --- | --- |
| Afrikaans | `af-ZA` | Afrikaans | — | Latin |
| Amharic | `am-ET` | አማርኛ | — | Ethiopic |
| Arabic | `ar-SA` | العربية | yes | Arabic |
| Azerbaijani | `az-AZ` | Azərbaycan | — | Latin |
| Belarusian | `be-BY` | Беларуская | — | Cyrillic |
| Bulgarian | `bg-BG` | Български | yes | Cyrillic |
| Bengali | `bn-BD` | বাংলা | yes | Bengali |
| Catalan | `ca-ES` | Català | — | Latin |
| Czech | `cs-CZ` | Čeština | yes | Latin |
| Danish | `da-DK` | Dansk | yes | Latin |
| German | `de-DE` | Deutsch | yes | Latin |
| Greek | `el-GR` | Ελληνικά | yes | Greek |
| English (US) | `en-US` | English | yes | Latin |
| English (UK) | `en-GB` | English | yes | Latin |
| English (Nigeria) | `en-NG` | English | yes | Latin |
| Spanish | `es-ES` | Español | yes | Latin |
| Spanish (Mexico) | `es-MX` | Español | yes | Latin |
| Estonian | `et-EE` | Eesti | — | Latin |
| Basque | `eu-ES` | Euskara | — | Latin |
| Persian | `fa-IR` | فارسی | yes | Arabic |
| Finnish | `fi-FI` | Suomi | yes | Latin |
| Filipino | `fil-PH` | Filipino | yes | Latin |
| French | `fr-FR` | Français | yes | Latin |
| Galician | `gl-ES` | Galego | — | Latin |
| Gujarati | `gu-IN` | ગુજરાતી | yes | Gujarati |
| Hausa | `ha-NG` | Hausa | — | Latin |
| Hebrew | `he-IL` | עברית | yes | Hebrew |
| Hindi | `hi-IN` | हिन्दी | yes | Devanagari |
| Croatian | `hr-HR` | Hrvatski | yes | Latin |
| Hungarian | `hu-HU` | Magyar | yes | Latin |
| Armenian | `hy-AM` | Հայերեն | — | Armenian |
| Indonesian | `id-ID` | Bahasa Indonesia | yes | Latin |
| Igbo | `ig-NG` | Igbo | — | Latin |
| Icelandic | `is-IS` | Íslenska | — | Latin |
| Italian | `it-IT` | Italiano | yes | Latin |
| Japanese | `ja-JP` | 日本語 | yes | Japanese |
| Javanese | `jv-ID` | Basa Jawa | yes | Latin |
| Georgian | `ka-GE` | ქართული | — | Georgian |
| Kazakh | `kk-KZ` | Қазақша | — | Cyrillic |
| Khmer | `km-KH` | ខ្មែរ | — | Khmer |
| Kannada | `kn-IN` | ಕನ್ನಡ | yes | Kannada |
| Korean | `ko-KR` | 한국어 | yes | Hangul |
| Lao | `lo-LA` | ລາວ | yes | Lao |
| Lithuanian | `lt-LT` | Lietuvių | — | Latin |
| Latvian | `lv-LV` | Latviešu | — | Latin |
| Macedonian | `mk-MK` | Македонски | yes | Cyrillic |
| Malayalam | `ml-IN` | മലയാളം | yes | Malayalam |
| Mongolian | `mn-MN` | Монгол | — | Cyrillic |
| Marathi | `mr-IN` | मराठी | yes | Devanagari |
| Malay | `ms-MY` | Bahasa Melayu | yes | Latin |
| Burmese | `my-MM` | မြန်မာ | yes | Myanmar |
| Nepali | `ne-NP` | नेपाली | yes | Devanagari |
| Dutch | `nl-NL` | Nederlands | yes | Latin |
| Norwegian | `no-NO` | Norsk | yes | Latin |
| Punjabi | `pa-IN` | ਪੰਜਾਬੀ | yes | Gurmukhi |
| Polish | `pl-PL` | Polski | yes | Latin |
| Portuguese (Brazil) | `pt-BR` | Português | yes | Latin |
| Portuguese (Portugal) | `pt-PT` | Português | yes | Latin |
| Romanian | `ro-RO` | Română | yes | Latin |
| Russian | `ru-RU` | Русский | yes | Cyrillic |
| Sinhala | `si-LK` | සිංහල | yes | Sinhala |
| Slovak | `sk-SK` | Slovenčina | yes | Latin |
| Slovenian | `sl-SI` | Slovenščina | yes | Latin |
| Albanian | `sq-AL` | Shqip | — | Latin |
| Serbian | `sr-RS` | Српски | yes | Cyrillic |
| Sundanese | `su-ID` | Basa Sunda | yes | Latin |
| Swahili | `sw-KE` | Kiswahili | yes | Latin |
| Swedish | `sv-SE` | Svenska | yes | Latin |
| Swahili (Tanzania) | `sw-TZ` | Kiswahili | yes | Latin |
| Tamil | `ta-IN` | தமிழ் | yes | Tamil |
| Telugu | `te-IN` | తెలుగు | yes | Telugu |
| Thai | `th-TH` | ไทย | yes | Thai |
| Turkish | `tr-TR` | Türkçe | yes | Latin |
| Ukrainian | `uk-UA` | Українська | yes | Cyrillic |
| Urdu | `ur-PK` | اردو | yes | Arabic |
| Uzbek | `uz-UZ` | Oʻzbek | yes | Latin |
| Vietnamese | `vi-VN` | Tiếng Việt | yes | Latin |
| Yoruba | `yo-NG` | Yorùbá | — | Latin |
| Chinese (Simplified) | `zh-CN` | 简体中文 | yes | Han |
| Chinese (Traditional) | `zh-TW` | 繁體中文 | yes | Han |
| Zulu | `zu-ZA` | isiZulu | yes | Latin |

Legend: **yes** = usually available on-device with Google speech services;
**—** = you must use a cloud transcription provider (Providers screen) or install a third-party
recogniser that supports it.

## Languages that need a cloud transcription provider

Afrikaans, Amharic, Azerbaijani, Belarusian, Catalan, Estonian, Basque, Galician, Hausa, Armenian, Igbo, Icelandic, Georgian, Kazakh, Khmer, Lithuanian, Latvian, Mongolian, Albanian, Yoruba

For these, pick **Audio source → Microphone** and **Engine → Cloud**, then add an
OpenAI-compatible transcription endpoint in *Providers* (for example a self-hosted
`faster-whisper` server exposing `/v1/audio/transcriptions`, or any compatible paid API).
The app states clearly in that screen which engines are free and which may cost money.

## Languages with translation but no on-device recognition, and vice versa

* The registry marks `translate = true` for 80 of 81 entries (Amharic is recognised as a gap).
* `English (Nigeria)`, `Yoruba`, `Hausa` and `Igbo` are included deliberately for West African
  audiences; Yoruba/Hausa/Igbo translation works offline through the bundled glossary for common
  words and online through MyMemory for full sentences.

## Right-to-left and CJK handling

* RTL scripts (Arabic, Hebrew, Persian, Urdu) switch the caption block to RTL text direction,
  and the "uppercase translation" style option is automatically suppressed.
* CJK languages skip sentence-case fixing and word-spacing heuristics, and caption lines are
  chunked by character count instead of words.
* The language detector scores scripts first (Arabic, Han, Hangul, Cyrillic, Devanagari, kana,
  Greek, Hebrew, Thai) and falls back to stop-word voting for Latin-script languages, so
  auto-detect works without any network call.
