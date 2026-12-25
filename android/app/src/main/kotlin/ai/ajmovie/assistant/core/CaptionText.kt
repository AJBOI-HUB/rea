package ai.ajmovie.assistant.core

/**
 * Composes the exact string that the caption canvas draws for a cue.
 *
 * Kept out of the Android view so the caption text can be asserted in the JVM tests and printed
 * by `tests/src/CaptionSim.kt` — the same function the overlay uses, not a copy of it.
 */
object CaptionText {

    /**
     * @param text the string to render (empty when there is nothing to show)
     * @param translationStart index where the translation begins, -1 when absent
     * @param translationEnd index one past the translation
     */
    data class Composed(val text: String, val translationStart: Int = -1, val translationEnd: Int = -1) {
        val hasTranslation: Boolean get() = translationStart >= 0 && translationEnd > translationStart
        val lines: List<String> get() = if (text.isEmpty()) emptyList() else text.split('\n')
        override fun toString(): String = text
    }

    fun compose(
        cue: SubtitleCue?,
        partial: String? = null,
        mode: SubtitleMode = SubtitleMode.BOTH,
        uppercaseTranslation: Boolean = false
    ): Composed {
        val original = (cue?.text ?: partial)?.trim().orEmpty()
        val rawTranslation = cue?.translation?.trim().orEmpty()
        // Uppercasing is pointless for scripts without letter case (Arabic, Han, kana, Thai …).
        val translation =
            if (uppercaseTranslation && TextPolish.hasLetterCase(rawTranslation)) rawTranslation.uppercase()
            else rawTranslation

        val showOriginal = mode != SubtitleMode.TRANSLATED || translation.isEmpty()
        val showTranslation = mode != SubtitleMode.ORIGINAL && translation.isNotEmpty()

        if (!showOriginal && !showTranslation) return Composed("")

        val sb = StringBuilder()
        if (showOriginal && original.isNotEmpty()) sb.append(original)
        var start = -1
        var end = -1
        if (showTranslation) {
            if (sb.isNotEmpty()) sb.append('\n')
            start = sb.length
            sb.append(translation)
            end = sb.length
        }
        return Composed(sb.toString(), start, end)
    }
}
