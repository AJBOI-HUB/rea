package ai.ajmovie.assistant.core

/**
 * Turns a stream of speech-engine results into timed subtitle cues.
 *
 * This is the piece that decides *what appears on screen*: it polishes the text, detects the
 * spoken language when auto-detect is on, stamps the cue with a start/end time relative to the
 * session and keeps the session transcript in sync when a translation arrives later.
 *
 * It is deliberately free of Android imports so the exact same code can run
 *  - in the app (through [ai.ajmovie.assistant.app.SessionController]),
 *  - in the JVM test suite, and
 *  - in `tests/src/CaptionSim.kt`, which replays scripted dialogues through it and prints the
 *    caption timeline that would be drawn.
 *
 * That matters: a caption bug used to be observable only on a phone. Now the assembly logic is
 * exercised on every build.
 */
class CaptionAssembler(
    /** Wall-clock time the caption session started; cue timings are relative to it. */
    private val sessionStartMs: Long,
    /** Configured source language (BCP-47). */
    private val sourceLanguage: () -> String,
    /** Configured subtitle language (BCP-47); blank means "do not translate". */
    private val targetLanguage: () -> String,
    /** When true the spoken language is detected per utterance instead of assumed. */
    private val autoDetect: () -> Boolean
) {

    private val cues = mutableListOf<SubtitleCue>()
    private var nextId = 1L
    private var detected: String? = null

    /** Language detected from the last final utterance, when auto-detect is enabled. */
    val detectedLanguage: String? get() = detected

    /** Effective language the engine should listen for (detected language wins once known). */
    fun listenLanguage(): String {
        val configured = sourceLanguage().ifBlank { "en-US" }
        return if (autoDetect() && detected != null) detected!! else configured
    }

    fun transcript(): List<SubtitleCue> = cues.toList()

    fun cueCount(): Int = cues.size

    fun clear() {
        cues.clear()
        nextId = 1L
        detected = null
    }

    /** Tidied in-flight hypothesis, ready to draw. */
    fun partial(text: String): String {
        if (text.isBlank()) return ""
        val lang = detected ?: sourceLanguage()
        return TextPolish.tidySentence(TextPolish.collapseRepetition(TextPolish.normalizeSpacing(text)), lang)
    }

    /**
     * Builds the cue for a completed utterance.
     *
     * @param capturedAtMs wall-clock time the utterance ended (recogniser/segmenter time).
     * @return the new cue, or null when the utterance produced no usable text.
     */
    fun final(text: String, languageCode: String?, capturedAtMs: Long): SubtitleCue? {
        if (text.isBlank()) return null
        val spoken = languageCode?.takeIf { it.isNotBlank() } ?: sourceLanguage().ifBlank { "en-US" }
        if (autoDetect()) {
            val result = LanguageDetector.detect(text, spoken)
            // Only trust detection when it found real evidence; "no distinctive markers"
            // (confidence 0.3) must not override the language the engine was told to hear.
            detected = if (result.confidence >= 0.4f) result.bcp47 else spoken
        }
        val lang = detected ?: spoken
        val polished = TextPolish.tidySentence(text, lang)
        if (polished.isBlank()) return null
        val endMs = (capturedAtMs - sessionStartMs).coerceAtLeast(0L)
        val durationMs = TextPolish.estimateDurationMs(polished)
        val cue = SubtitleCue(
            id = nextId++,
            startMs = (endMs - durationMs).coerceAtLeast(0L),
            endMs = endMs,
            text = polished,
            translation = null,
            lang = lang
        )
        cues.add(cue)
        return cue
    }

    /** True when this cue still needs translating for the configured subtitle language. */
    fun needsTranslation(cue: SubtitleCue): Boolean {
        val target = targetLanguage()
        if (target.isBlank()) return false
        val spoken = cue.lang ?: sourceLanguage()
        return !LanguageDetector.sameLanguage(spoken, target)
    }

    /**
     * Attaches a translation to an existing cue and keeps the transcript in sync.
     *
     * @return the updated cue (to redraw), or null when there is nothing to attach — e.g. the
     *         provider failed and echoed the original text back.
     */
    fun withTranslation(cue: SubtitleCue, text: String?, error: String? = null): SubtitleCue? {
        if (text.isNullOrBlank()) return null
        if (text.trim().equals(cue.text.trim(), ignoreCase = true)) return null
        if (error != null && text.isBlank()) return null
        val updated = cue.copy(translation = text.trim())
        val index = cues.indexOfFirst { it.id == cue.id }
        if (index >= 0) cues[index] = updated
        return updated
    }

    /** The lines that will be drawn for a cue, in draw order (original then translation). */
    fun displayLines(cue: SubtitleCue?, mode: SubtitleMode): List<String> {
        if (cue == null) return emptyList()
        val original = cue.text.trim()
        val translation = cue.translation?.trim().orEmpty()
        return when (mode) {
            SubtitleMode.ORIGINAL -> listOfNotNull(original.takeIf { it.isNotEmpty() })
            SubtitleMode.TRANSLATED ->
                if (translation.isNotEmpty()) listOf(translation)
                else listOfNotNull(original.takeIf { it.isNotEmpty() })
            SubtitleMode.BOTH -> buildList {
                if (original.isNotEmpty()) add(original)
                if (translation.isNotEmpty()) add(translation)
            }
        }
    }
}
