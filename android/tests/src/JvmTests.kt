package ai.ajmovie.assistant.tests

import ai.ajmovie.assistant.capture.WavEncoder
import ai.ajmovie.assistant.core.CaptionAssembler
import ai.ajmovie.assistant.core.CaptionText
import ai.ajmovie.assistant.core.Glossary
import ai.ajmovie.assistant.core.LanguageCatalog
import ai.ajmovie.assistant.core.LanguageDetector
import ai.ajmovie.assistant.core.SubtitleCue
import ai.ajmovie.assistant.core.SubtitleFormats
import ai.ajmovie.assistant.core.SubtitleMode
import ai.ajmovie.assistant.core.TextPolish

/**
 * JVM test harness for the platform-independent core (no Robolectric, no JUnit, no Gradle).
 *
 * Everything tested here is the logic that decides whether captions are correct: subtitle
 * parsing/serialisation, cue timing, sentence polishing, language detection, the language
 * registry, WAV framing and the offline glossary. Run with scripts/run-tests.sh.
 */
private var passed = 0
private var failed = 0
private val failures = mutableListOf<String>()

private fun check(name: String, condition: Boolean, detail: String = "") {
    if (condition) {
        passed++
    } else {
        failed++
        failures.add("$name ${if (detail.isNotEmpty()) "-> $detail" else ""}")
        println("  FAIL  $name ${if (detail.isNotEmpty()) "($detail)" else ""}")
    }
}

private fun checkEq(name: String, expected: Any?, actual: Any?) =
    check(name, expected == actual, "expected=<$expected> actual=<$actual>")

private fun section(title: String) = println("\n[$title]")

fun main() {
    println("AJ Movie AI — core logic tests")

    testCaptionAssembler()
    testCaptionText()
    testDetectorRegressions()
    testSrtParsing()
    testVttParsing()
    testSerialisation()
    testCueTiming()
    testTextPolish()
    testLanguageDetection()
    testLanguageCatalog()
    testWavEncoder()
    testGlossary()

    println("\n──────────────────────────────────────────────")
    println("passed=$passed failed=$failed")
    if (failed > 0) {
        println("FAILURES:")
        failures.forEach { println(" - $it") }
        kotlin.system.exitProcess(1)
    }
    println("ALL TESTS PASSED")
}


// ------------------------------------------------------- caption assembly / rendering
private fun testCaptionAssembler() {
    section("Caption assembly")
    val start = 1_700_000_000_000L
    val asm = CaptionAssembler(start, { "en-US" }, { "fr-FR" }, { false })

    checkEq("partial is tidied", "Hello there.", asm.partial("hello there"))
    check("blank partial ignored", asm.partial("   ").isEmpty())
    checkEq("nothing captured yet", 0, asm.cueCount())

    val first = asm.final("we are not going back", null, start + 3_000)
    check("first cue created", first != null)
    checkEq("cue text polished", "We are not going back.", first?.text)
    checkEq("cue ends at capture time", 3_000L, first?.endMs)
    check("cue has a drawable duration", (first!!.endMs - first.startMs) in 900..6500)
    checkEq("cue language from engine", "en-US", first.lang)
    checkEq("cue id starts at 1", 1L, first.id)

    val second = asm.final("not this time", "en-US", start + 7_000)
    check("second cue created", second != null)
    check("ids increase", second!!.id > first.id)
    check("captions stay ordered", second.startMs >= first.startMs)
    checkEq("transcript holds both", 2, asm.cueCount())
    check("blank final ignored", asm.final("  ", null, start + 8_000) == null)

    // translation wiring, exactly as SessionController does it
    check("needs translation en→fr", asm.needsTranslation(first))
    val updated = asm.withTranslation(first, "  Nous ne reviendrons pas.  ")
    checkEq("translation attached and trimmed", "Nous ne reviendrons pas.", updated?.translation)
    checkEq("transcript updated in place", "Nous ne reviendrons pas.", asm.transcript()[0].translation)
    check("identical text is not a translation", asm.withTranslation(first, first.text) == null)
    check("blank translation ignored", asm.withTranslation(first, "   ") == null)

    // display modes
    checkEq("both mode draws two lines", 2, asm.displayLines(updated, SubtitleMode.BOTH).size)
    checkEq("translated mode draws one line", "Nous ne reviendrons pas.",
        asm.displayLines(updated, SubtitleMode.TRANSLATED).single())
    checkEq("original mode draws the source", "We are not going back.",
        asm.displayLines(updated, SubtitleMode.ORIGINAL).single())
    checkEq("translated mode falls back to source", listOf("We are not going back."),
        asm.displayLines(first, SubtitleMode.TRANSLATED))

    // same-language sessions must not call the translator
    val sameAsm = CaptionAssembler(start, { "en-US" }, { "en-GB" }, { false })
    val sameCue = sameAsm.final("hello there", "en-US", start + 2_000)!!
    check("en→en-GB is not translated", !sameAsm.needsTranslation(sameCue))

    // no target language configured
    val noTarget = CaptionAssembler(start, { "en-US" }, { "" }, { false })
    check("blank target never translates", !noTarget.needsTranslation(noTarget.final("hi", null, start + 1_500)!!))

    // auto-detect drives the listening language
    val auto = CaptionAssembler(start, { "en-US" }, { "en-US" }, { true })
    val french = auto.final("Bonjour, comment allez-vous aujourd'hui ?", null, start + 4_000)!!
    checkEq("auto-detect labels french", "fr-FR", french.lang)
    check("auto-detect switches the listen language", auto.listenLanguage().startsWith("fr"))
    check("detected language exposed", auto.detectedLanguage != null)

    // reset
    auto.clear()
    checkEq("clear empties the transcript", 0, auto.cueCount())
    check("clear resets detection", auto.detectedLanguage == null)
}

private fun testCaptionText() {
    section("Caption text composition")
    val cue = SubtitleCue(
        id = 1, startMs = 0, endMs = 2_000,
        text = "We are not going back.", translation = "Nous ne reviendrons pas.", lang = "en-US"
    )

    val both = CaptionText.compose(cue, null, SubtitleMode.BOTH, uppercaseTranslation = false)
    checkEq("both: source first", "We are not going back.", both.lines[0])
    checkEq("both: translation second", "Nous ne reviendrons pas.", both.lines[1])
    checkEq("both: translation span start", "We are not going back.\n".length, both.translationStart)
    checkEq("both: translation span end", both.text.length, both.translationEnd)
    check("both: hasTranslation", both.hasTranslation)
    checkEq("both: exactly two lines", 2, both.lines.size)

    checkEq("original mode", "We are not going back.", CaptionText.compose(cue, null, SubtitleMode.ORIGINAL).text)
    checkEq("translated mode", "Nous ne reviendrons pas.", CaptionText.compose(cue, null, SubtitleMode.TRANSLATED).text)

    val noTranslation = cue.copy(translation = null)
    checkEq("translated falls back", "We are not going back.",
        CaptionText.compose(noTranslation, null, SubtitleMode.TRANSLATED).text)
    check("both without translation draws one line",
        CaptionText.compose(noTranslation, null, SubtitleMode.BOTH).lines.size == 1)

    val upper = CaptionText.compose(cue, null, SubtitleMode.BOTH, uppercaseTranslation = true)
    checkEq("uppercase applies to translation", "NOUS NE REVIENDRONS PAS.", upper.lines[1])
    checkEq("uppercase leaves source alone", "We are not going back.", upper.lines[0])

    val arabic = SubtitleCue(
        id = 2, startMs = 0, endMs = 1_500,
        text = "Bonjour", translation = "مرحبا بكم", lang = "ar-SA"
    )
    checkEq("uppercase suppressed for arabic", "مرحبا بكم",
        CaptionText.compose(arabic, null, SubtitleMode.TRANSLATED, uppercaseTranslation = true).text)

    checkEq("live partial renders", "Hello there.", CaptionText.compose(null, "Hello there.").text)
    check("empty cue draws nothing", CaptionText.compose(null, null).text.isEmpty())
    checkEq("empty cue has no lines", 0, CaptionText.compose(null, null).lines.size)
}

private fun testDetectorRegressions() {
    section("Detector regressions (from the caption simulation)")
    // These three sentences used to be mislabelled, which made the app request
    // translations with the wrong language pair and left foreign dialogue untranslated.
    val french = LanguageDetector.detect("Bonjour, comment allez-vous aujourd'hui ?", "en-US")
    checkEq("french short sentence", "fr-FR", french.bcp47)
    val spanish = LanguageDetector.detect("¿Dónde está la salida de emergencia?", "en-US")
    checkEq("spanish question", "es-ES", spanish.bcp47)
    val german = LanguageDetector.detect("Wir müssen jetzt gehen, sofort.", "en-US")
    checkEq("german sentence", "de-DE", german.bcp47)
    checkEq("english unaffected", "en-US", LanguageDetector.detect("Everything is going to be fine.", "en-US").bcp47)

    // Ties used to be resolved by HashMap iteration order (non-deterministic).
    val first = LanguageDetector.detect("está", "en-US").bcp47
    var stable = true
    repeat(50) { if (LanguageDetector.detect("está", "en-US").bcp47 != first) stable = false }
    check("tie-breaking is deterministic", stable, first)
    checkEq("tie prefers the engine's hint", "pt-BR", LanguageDetector.detect("está", "pt-BR").bcp47)

    // Hyphenated / elided forms must still vote.
    checkEq("hyphen split aids french", "fr-FR", LanguageDetector.detect("allez-vous bien", "en-US").bcp47)
    // Diacritics break otherwise-even scores.
    checkEq("ñ means spanish", "es-ES", LanguageDetector.detect("mañana", "en-US").bcp47)
    // No evidence at all keeps the hint and reports low confidence.
    val none = LanguageDetector.detect("xyzzy plugh", "de-DE")
    checkEq("no evidence keeps hint", "de-DE", none.bcp47)
    check("no evidence is low confidence", none.confidence < 0.4f, none.confidence.toString())
}

// --------------------------------------------------------------------- SRT / VTT
private fun testSrtParsing() {
    section("SRT parsing")
    val srt = """
        1
        00:00:01,000 --> 00:00:03,500
        Hello there, <i>friend</i>.

        2
        00:00:04,000 --> 00:00:06,000
        We are not going back.
        Not this time.

        3
        broken timestamp
        should be skipped

        4
        00:00:07,000 --> 00:00:05,000
        Reversed timing should clamp.
    """.trimIndent()

    val result = SubtitleFormats.parse(srt, "movie.srt")
    checkEq("cue count (bad block skipped, reversed clamped)", 3, result.cues.size)
    checkEq("html tags stripped", "Hello there, friend.", result.cues[0].text)
    checkEq("start ms", 1000L, result.cues[0].startMs)
    checkEq("end ms", 3500L, result.cues[0].endMs)
    check("multi-line body kept", result.cues[1].text.contains("Not this time."))
    check("warned about bad block", result.warnings.isNotEmpty())
    check("reversed timing clamped", result.cues[2].endMs >= result.cues[2].startMs + 400)

    val crlf = "1\r\n00:00:00,500 --> 00:00:02,000\r\nCRLF line\r\n"
    val crlfResult = SubtitleFormats.parse(crlf, "x.srt")
    checkEq("CRLF parsed", 1, crlfResult.cues.size)
    checkEq("CRLF timing", 500L, crlfResult.cues[0].startMs)

    val empty = SubtitleFormats.parse("", "empty.srt")
    checkEq("empty file has no cues", 0, empty.cues.size)
}

private fun testVttParsing() {
    section("WebVTT parsing")
    val vtt = """
        WEBVTT
        Kind: captions
        Language: en

        1
        00:00:02.000 --> 00:00:04.000
        First &amp; second line

        00:04.500 --> 00:06.000
        Short form timestamp
    """.trimIndent()

    val result = SubtitleFormats.parse(vtt, "movie.vtt")
    checkEq("vtt cue count", 2, result.cues.size)
    checkEq("vtt entity decoded", "First & second line", result.cues[0].text)
    checkEq("vtt short timestamp start", 4500L, result.cues[1].startMs)
    check("vtt detected by content", SubtitleFormats.parse(vtt, "").cues.size == 2)
}

private fun testSerialisation() {
    section("SRT / VTT serialisation")
    val cues = listOf(
        SubtitleCue(0, 1500, "Line one.", translation = "Ligne un."),
        SubtitleCue(2000, 4000, "Line two.", translation = "Ligne deux.")
    )
    val srt = SubtitleFormats.toSrt(cues)
    check("srt has numbering", srt.startsWith("1\n00:00:00,000 --> 00:00:01,500"))
    check("srt contains text", srt.contains("Line one."))
    val reparsed = SubtitleFormats.parse(srt, "roundtrip.srt")
    checkEq("srt round trip cue count", 2, reparsed.cues.size)
    checkEq("srt round trip text", "Line two.", reparsed.cues[1].text)

    val translatedSrt = SubtitleFormats.toSrt(cues, translated = true)
    check("translated srt uses translation", translatedSrt.contains("Ligne un."))

    val vtt = SubtitleFormats.toVtt(cues)
    check("vtt header", vtt.startsWith("WEBVTT"))
    check("vtt dot separator", vtt.contains("00:00:00.000 --> 00:00:01.500"))
    val vttReparsed = SubtitleFormats.parse(vtt, "roundtrip.vtt")
    checkEq("vtt round trip", 2, vttReparsed.cues.size)
}

private fun testCueTiming() {
    section("Cue timing")
    val cues = listOf(
        SubtitleCue(0, 1000, "a"),
        SubtitleCue(1000, 2000, "b"),
        SubtitleCue(3000, 4000, "c")
    )
    checkEq("cue at 0", "a", SubtitleFormats.cueAt(cues, 0)?.text)
    checkEq("cue at 1500", "b", SubtitleFormats.cueAt(cues, 1500)?.text)
    check("gap returns null", SubtitleFormats.cueAt(cues, 2500) == null)
    checkEq("cue at 3500", "c", SubtitleFormats.cueAt(cues, 3500)?.text)
    check("after end returns null", SubtitleFormats.cueAt(cues, 9999) == null)
    // delay shifts the cue window later
    checkEq("delay +1000 shows b at 500", null, SubtitleFormats.cueAt(cues, 500, 1000)?.text)
    checkEq("delay +1000 shows a at 500", "a", SubtitleFormats.cueAt(cues, 1500, 1000)?.text)

    val shifted = SubtitleFormats.shift(cues, 500)
    checkEq("shift start", 500L, shifted[0].startMs)
    checkEq("shift keeps order", 3500L, shifted[2].startMs)
    val negative = SubtitleFormats.shift(cues, -500)
    checkEq("negative shift clamps at 0", 0L, negative[0].startMs)
    checkEq("negative shift moves end", 500L, negative[0].endMs)
}

// ------------------------------------------------------------------ text polish
private fun testTextPolish() {
    section("Text polishing")
    checkEq("capitalise + full stop", "Hello there.", TextPolish.tidySentence("hello there"))
    checkEq("keeps existing punctuation", "What happened?", TextPolish.tidySentence("what happened?"))
    checkEq("capitalises after sentence", "Stop. Go now.", TextPolish.tidySentence("stop. go now."))
    checkEq("fixes lowercase i", "I think I can.", TextPolish.tidySentence("i think i can"))
    checkEq("collapse repeated words", "hello there", TextPolish.collapseRepetition("hello hello there there"))
    checkEq("collapse triple loop", "we go", TextPolish.collapseRepetition("we go go go"))
    check("cjk untouched", TextPolish.tidySentence("你好世界", "zh-CN") == "你好世界")
    checkEq("merge partial prefix", "the car is red", TextPolish.mergePartial("the car", "the car is red"))
    checkEq("merge partial new sentence", "the car came", TextPolish.mergePartial("the car", "came"))
    val chunks = TextPolish.chunkForCaptions("one two three four five six seven eight", 12)
    check("chunking splits", chunks.size > 1)
    check("chunk parts within budget", chunks.all { it.length <= 12 })
    check("chunking preserves words", chunks.joinToString(" ") == "one two three four five six seven eight")
    val longDuration = TextPolish.estimateDurationMs("word ".repeat(40))
    check("duration clamps high", longDuration in 900..6500)
    check("empty text duration fallback", TextPolish.estimateDurationMs("") >= 900)
    check("latin case detection", TextPolish.usesLatinCase("fr-FR") && !TextPolish.usesLatinCase("ja-JP"))
    check("uppercase allowed for cased text", TextPolish.hasLetterCase("bonjour"))
    check("uppercase skipped for arabic", !TextPolish.hasLetterCase("مرحبا"))
    check("uppercase skipped for han", !TextPolish.hasLetterCase("我们今天看电影"))
    val cjk = TextPolish.chunkForCaptions("我们今天去看电影吧然后我们去吃饭好吗", 8)
    check("cjk chunking by characters", cjk.size >= 3 && cjk.all { it.length <= 8 }, cjk.toString())
    check("cjk chunking preserves text", cjk.joinToString("") == "我们今天去看电影吧然后我们去吃饭好吗")
}

// ------------------------------------------------------------------ language AI
private fun testLanguageDetection() {
    section("Language detection")
    checkEq("arabic script", "ar-SA", LanguageDetector.detect("مرحبا كيف حالك اليوم").bcp47)
    checkEq("han script", "zh-CN", LanguageDetector.detect("我们今天去看电影吧").bcp47)
    checkEq("hangul script", "ko-KR", LanguageDetector.detect("오늘 영화를 봅시다").bcp47)
    checkEq("cyrillic script", "ru-RU", LanguageDetector.detect("Привет как дела сегодня").bcp47)
    checkEq("devanagari script", "hi-IN", LanguageDetector.detect("आज हम फिल्म देखेंगे").bcp47)
    check("kana/han japanese", LanguageDetector.detect("これはとても面白いですね").bcp47 in setOf("ja-JP", "zh-CN"))

    val french = LanguageDetector.detect("Je ne sais pas, mais vous êtes très gentil avec nous")
    checkEq("french stop-words", "fr-FR", french.bcp47)
    val spanish = LanguageDetector.detect("No sé qué hacer, pero está muy bien para nosotros")
    checkEq("spanish stop-words", "es-ES", spanish.bcp47)
    val english = LanguageDetector.detect("I don't know what you are talking about, but it's fine")
    checkEq("english stop-words", "en-US", english.bcp47)
    val yoruba = LanguageDetector.detect("Mo nífẹ̀ẹ́ rẹ, ati pe kò sí nkan")
    check("yoruba scored", yoruba.confidence > 0.2f)
    check("same language detects iso equality", LanguageDetector.sameLanguage("en-US", "en-GB"))
    check("different language detected", !LanguageDetector.sameLanguage("en-US", "fr-FR"))
    checkEq("empty text falls back to hint", "fr-FR", LanguageDetector.detect("", "fr-FR").bcp47)
}

private fun testLanguageCatalog() {
    section("Language catalog")
    check("catalog is large", LanguageCatalog.all.size >= 70)
    checkEq("catalog has no duplicate codes", LanguageCatalog.all.size, LanguageCatalog.all.map { it.code }.distinct().size)
    checkEq("find by exact code", "French", LanguageCatalog.find("fr-FR")?.englishName)
    checkEq("find by iso", "French", LanguageCatalog.find("fr")?.englishName)
    checkEq("iso mapping", "yo", LanguageCatalog.toIso("yo-NG"))
    checkEq("zh provider code", "zh", LanguageCatalog.toProviderCode("zh-CN"))
    check("yoruba present", LanguageCatalog.find("yo-NG") != null)
    check("hausa present", LanguageCatalog.find("ha-NG") != null)
    check("igbo present", LanguageCatalog.find("ig-NG") != null)
    check("all requested languages present", listOf("en-US", "fr-FR", "es-ES", "ar-SA", "pt-BR", "de-DE", "zh-CN", "ja-JP", "ko-KR", "hi-IN", "yo-NG", "ha-NG", "ig-NG")
        .all { LanguageCatalog.find(it) != null })
    check("device stt subset", LanguageCatalog.deviceSttLanguages().size in 40..80)
    check("translation targets", LanguageCatalog.translationTargets().size >= 70)
}

private fun testWavEncoder() {
    section("WAV encoder")
    val pcm = ByteArray(1600) // 50 ms of 16 kHz mono
    val wav = WavEncoder.wrap(pcm, 16_000, 1, 16)
    checkEq("header size", 44 + pcm.size, wav.size)
    checkEq("riff tag", "RIFF", String(wav, 0, 4, Charsets.US_ASCII))
    checkEq("wave tag", "WAVE", String(wav, 8, 4, Charsets.US_ASCII))
    checkEq("fmt tag", "fmt ", String(wav, 12, 4, Charsets.US_ASCII))
    checkEq("data tag", "data", String(wav, 36, 4, Charsets.US_ASCII))
    val sampleRate = (wav[24].toInt() and 0xFF) or ((wav[25].toInt() and 0xFF) shl 8) or
        ((wav[26].toInt() and 0xFF) shl 16) or ((wav[27].toInt() and 0xFF) shl 24)
    checkEq("sample rate in header", 16_000, sampleRate)
    val dataSize = (wav[40].toInt() and 0xFF) or ((wav[41].toInt() and 0xFF) shl 8) or
        ((wav[42].toInt() and 0xFF) shl 16) or ((wav[43].toInt() and 0xFF) shl 24)
    checkEq("data size in header", pcm.size, dataSize)

    val loud = ByteArray(320) { if (it % 2 == 0) 0x00 else 0x40 } // amplitude 0x4000
    val rms = WavEncoder.rms(loud)
    check("rms of loud signal", rms > 0.3f, "rms=$rms")
    check("rms of silence", WavEncoder.rms(ByteArray(320)) == 0f)
}

private fun testGlossary() {
    section("Offline glossary")
    checkEq("word translation fr", "bonjour", Glossary.translateWord("Hello", "fr"))
    check("unknown word null", Glossary.translateWord("spaceship", "fr") == null)
    val (translated, replaced) = Glossary.translateSentence("hello friend", "fr")
    check("sentence translation replaces words", replaced >= 1, translated)
    check("definition available", Glossary.define("heist")?.contains("robbery") == true)
    check("definition missing returns null", Glossary.define("qwertyzz") == null)
    check("size label", Glossary.size().startsWith("≈"))
}
