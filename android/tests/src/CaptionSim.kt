package ai.ajmovie.assistant.tests

import ai.ajmovie.assistant.core.CaptionAssembler
import ai.ajmovie.assistant.core.CaptionText
import ai.ajmovie.assistant.core.LanguageDetector
import ai.ajmovie.assistant.core.SubtitleCue
import ai.ajmovie.assistant.core.SubtitleFormats
import ai.ajmovie.assistant.core.SubtitleMode

/**
 * End-to-end replay of the caption pipeline without a phone.
 *
 * It pushes scripted speech-engine results through the *real* assembly code
 * (`core.CaptionAssembler`), attaches translations the same way `SessionController` does, and
 * asks `core.CaptionText` — the function the overlay canvas calls — what would be drawn.
 *
 * What this proves: given recogniser output, the app produces timed, ordered, non-empty captions
 * in every display mode, the cue lookup used by the player finds them at the right moment, and
 * the SRT export round-trips. What it cannot prove: that a given phone's recogniser returns that
 * text in the first place (that needs a device), or that SurfaceFlinger draws the window.
 *
 * Usage: scripts/simulate-captions.sh
 */
private var failures = 0

private fun expect(condition: Boolean, message: String) {
    if (!condition) {
        failures++
        println("  FAIL  $message")
    }
}

private class Utterance(val partials: List<String>, val final: String, val atMs: Long)

private class Scenario(
    val title: String,
    val source: String,
    val target: String,
    val autoDetect: Boolean,
    val utterances: List<Utterance>
)

fun main() {
    println("AJ Movie AI — caption pipeline simulation (no device)\n")

    val scenarios = listOf(
        Scenario(
            title = "A · Phone microphone, on-device English → French",
            source = "en-US", target = "fr-FR", autoDetect = false,
            utterances = listOf(
                Utterance(listOf("We", "We are", "We are not going"), "We are not going back.", 3_600),
                Utterance(listOf("Not", "Not this"), "Not this time.", 7_100),
                Utterance(listOf("We go", "We go home", "We go home now."), "We go home now.", 11_400),
                Utterance(listOf("Do you", "Do you see"), "Do you see what they did?", 15_900)
            )
        ),
        Scenario(
            title = "B · Auto-detect, three languages in one film (→ English subtitles)",
            source = "en-US", target = "en-US", autoDetect = true,
            utterances = listOf(
                Utterance(listOf("Bonjour"), "Bonjour, comment allez-vous aujourd'hui ?", 4_000),
                Utterance(listOf("¿Dónde"), "¿Dónde está la salida de emergencia?", 8_500),
                Utterance(listOf("Wir"), "Wir müssen jetzt gehen, sofort.", 13_200),
                Utterance(listOf("Everything"), "Everything is going to be fine.", 17_600)
            )
        ),
        Scenario(
            title = "C · Cloud segmenter (internal audio), 4.2 s segments, English → Spanish",
            source = "en-US", target = "es-ES", autoDetect = false,
            utterances = listOf(
                Utterance(emptyList(), "The pickup is at midnight, at the docks.", 4_200),
                Utterance(emptyList(), "Bring the briefcase and come alone.", 8_400),
                Utterance(emptyList(), "If anyone follows you, the deal is off.", 12_600)
            )
        ),
        Scenario(
            title = "D · No translation configured (original subtitles only)",
            source = "en-US", target = "", autoDetect = false,
            utterances = listOf(
                Utterance(listOf("Run"), "Run!", 2_400),
                Utterance(listOf("Get"), "Get in the car!", 6_000)
            )
        )
    )

    scenarios.forEach { runScenario(it) }

    println()
    if (failures == 0) {
        println("SIMULATION PASSED — every scenario produced drawable captions")
    } else {
        println("SIMULATION FAILED ($failures problems)")
        kotlin.system.exitProcess(1)
    }
}

private fun runScenario(scenario: Scenario) {
    println("─".repeat(78))
    println(scenario.title)
    println("─".repeat(78))

    val sessionStart = 1_700_000_000_000L
    val assembler = CaptionAssembler(
        sessionStartMs = sessionStart,
        sourceLanguage = { scenario.source },
        targetLanguage = { scenario.target },
        autoDetect = { scenario.autoDetect }
    )

    // 1. partials must be drawable too (never blank, never a wall of text)
    scenario.utterances.forEach { utterance ->
        utterance.partials.forEach { partial ->
            val shown = assembler.partial(partial)
            expect(shown.isNotBlank(), "partial '$partial' produced empty text")
            expect(shown.length <= 120, "partial '$partial' is too long for the overlay")
        }
        // 2. feed the final result
        val cue = assembler.final(utterance.final, null, sessionStart + utterance.atMs)
        expect(cue != null, "final '${utterance.final}' produced no cue")
        if (cue != null) {
            expect(cue.text.isNotBlank(), "cue text blank")
            expect(cue.endMs >= cue.startMs, "cue ends before it starts")
            expect(cue.endMs - cue.startMs in 900..6500, "cue duration out of range: ${cue.endMs - cue.startMs}")
            // 3. translation, exactly as SessionController does it. No network/keys in the
            // harness, so the "translator" marks the text instead of inventing a translation —
            // what is being verified here is the plumbing, not translation quality.
            if (assembler.needsTranslation(cue)) {
                val marked = stubTranslate(cue.text, cue.lang ?: scenario.source, scenario.target)
                val updated = assembler.withTranslation(cue, marked)
                expect(updated != null, "translation was not attached to cue ${cue.id}")
                expect(updated?.translation?.isNotBlank() == true, "empty translation attached")
            }
        }
    }

    val cues = assembler.transcript()
    expect(cues.isNotEmpty(), "scenario produced no captions at all")

    // 4. ordered, non-overlapping in time
    cues.zipWithNext().forEach { (a, b) ->
        expect(b.startMs >= a.startMs, "cues out of order at ${b.startMs}")
        expect(b.startMs >= a.endMs - 1, "cue ${b.id} starts before cue ${a.id} ends")
    }

    // 5. what the overlay would draw, in every mode
    cues.forEach { cue ->
        SubtitleMode.values().forEach { mode ->
            val composed = CaptionText.compose(cue, null, mode, uppercaseTranslation = true)
            expect(composed.text.isNotBlank(), "mode $mode drew nothing for cue ${cue.id}")
            if (composed.hasTranslation) {
                expect(
                    composed.translationEnd <= composed.text.length,
                    "translation span out of bounds in mode $mode"
                )
            }
        }
    }

    // 6. the player's cue lookup finds each cue inside its own window
    cues.forEach { cue ->
        val found = SubtitleFormats.cueAt(cues, cue.endMs - 1)
        expect(found?.id == cue.id, "cueAt at ${cue.endMs - 1} returned the wrong cue")
    }

    // 7. SRT export round-trip
    val srt = SubtitleFormats.toSrt(cues)
    val reparsed = SubtitleFormats.parse(srt, "session.srt")
    expect(reparsed.cues.size == cues.size, "SRT round-trip lost cues (${reparsed.cues.size} vs ${cues.size})")
    expect(
        reparsed.cues.zip(cues).all { (a, b) -> a.text.trim() == b.text.trim() },
        "SRT round-trip changed the caption text"
    )

    // 8. print the timeline exactly as it would appear on screen
    println()
    cues.forEach { cue ->
        val lang = cue.lang ?: scenario.source
        val composed = CaptionText.compose(cue, null, SubtitleMode.BOTH, uppercaseTranslation = false)
        val stamp = "${fmt(cue.startMs)} → ${fmt(cue.endMs)}"
        println("  [$stamp] ($lang)")
        composed.lines.forEachIndexed { index, line ->
            val marker = if (index == 0) "   ▸ " else "     "
            println("$marker$line")
        }
    }
    if (scenario.target.isNotBlank() && cues.any { it.translation == null }) {
        println("  note: cues shown without a second line were the same language as the target,")
        println("        so no translation was requested (correct behaviour).")
    }
    println("  → ${cues.size} captions, ${dur(cues)} of dialogue, detected=${assembler.detectedLanguage ?: "—"}")
    println()
}

/**
 * Stand-in translator for the harness. It deliberately marks the text so nobody mistakes it for
 * a real translation; the app's own providers (MyMemory/LibreTranslate/OpenAI) need a network
 * and, for some, a key that this build environment does not have.
 */
private fun stubTranslate(text: String, from: String, to: String): String =
    "[$from→$to] " + text.replaceFirstChar { it.lowercaseChar() }

private fun fmt(ms: Long): String {
    val total = ms / 1000
    return "%d:%02d.%03d".format(total / 60, total % 60, ms % 1000)
}

private fun dur(cues: List<SubtitleCue>): String {
    val last = cues.lastOrNull()?.endMs ?: 0
    return "%.1fs".format(last / 1000.0)
}
