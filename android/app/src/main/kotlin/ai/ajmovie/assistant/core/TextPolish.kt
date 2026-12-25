package ai.ajmovie.assistant.core

/**
 * Turns raw recogniser output into subtitle-grade sentences.
 *
 * Speech engines return lowercase, unpunctuated, sometimes duplicated fragments
 * ("and then he said and then he said something"). This normalises that into
 * sentences that read like captions, and is fully unit-testable off-device.
 */
object TextPolish {

    private val sentenceEnders = charArrayOf('.', '!', '?', '…', '。', '！', '？')

    /** Collapse whitespace, keep single spaces between words. */
    fun normalizeSpacing(input: String): String =
        input.replace(Regex("[\\t\\u00A0]+"), " ")
            .replace(Regex(" *\\n *"), " ")
            .replace(Regex(" {2,}"), " ")
            .trim()

    /**
     * Removes immediate word-level repetition produced by streaming recognisers,
     * e.g. "hello hello there there" -> "hello there".
     */
    fun collapseRepetition(input: String): String {
        val words = normalizeSpacing(input).split(" ").filter { it.isNotEmpty() }
        if (words.size < 2) return words.joinToString(" ")
        val out = mutableListOf<String>()
        for (w in words) {
            // Streaming recognisers frequently emit the same word twice in a row; a single
            // occurrence reads correctly as a subtitle line.
            if (out.isNotEmpty() && out.last().equals(w, ignoreCase = true)) continue
            out.add(w)
        }
        return out.joinToString(" ")
    }

    /**
     * Fixes casing and adds terminal punctuation when the engine omitted it.
     * Iro/Sino-Tibetan scripts are left untouched because they do not use sentence case.
     */
    fun tidySentence(input: String, language: String = "en"): String {
        var text = collapseRepetition(normalizeSpacing(input))
        if (text.isEmpty()) return text
        if (!usesLatinCase(language)) return text

        text = text.replace(Regex("\\bi\\b"), "I")
        val sb = StringBuilder()
        var capitaliseNext = true
        for (ch in text) {
            if (capitaliseNext && ch.isLetter()) {
                sb.append(ch.uppercaseChar())
                capitaliseNext = false
            } else {
                sb.append(ch)
                if (ch in sentenceEnders) capitaliseNext = true
            }
        }
        text = sb.toString().trim()
        if (text.isNotEmpty() && text.last() !in sentenceEnders && !text.endsWith(",")) {
            text += "."
        }
        return text
    }

    /** True when the language uses Latin-style sentence casing. */
    fun usesLatinCase(language: String): Boolean {
        val l = language.lowercase().substringBefore('-')
        return l !in setOf("zh", "ja", "ko", "th", "lo", "my", "km", "yue")
    }

    /**
     * Merges a streamed partial with the previous final text, avoiding duplicated
     * prefixes ("the car" + "the car is red" -> "the car is red").
     */
    fun mergePartial(previous: String, incoming: String): String {
        val prev = normalizeSpacing(previous)
        val next = normalizeSpacing(incoming)
        if (prev.isEmpty()) return next
        if (next.isEmpty()) return prev
        if (next.startsWith(prev, ignoreCase = true)) return next
        if (prev.startsWith(next, ignoreCase = true)) return prev
        val tail = prev.takeLast(minOf(24, prev.length))
        if (next.lowercase().contains(tail.lowercase())) return next
        return "$prev $next"
    }

    /**
     * Split a long transcript into caption-sized chunks.
     *
     * Space-delimited scripts break on word boundaries; scripts written without spaces
     * (Han, kana, Hangul, Thai, Lao, Khmer, Burmese) break on character count, preferring a
     * break just after CJK punctuation so a sentence is not cut mid-clause.
     */
    fun chunkForCaptions(input: String, maxChars: Int = 84): List<String> {
        val text = normalizeSpacing(input)
        if (text.isEmpty()) return emptyList()
        if (text.length <= maxChars) return listOf(text)
        if (!text.contains(' ')) {
            val out = mutableListOf<String>()
            var index = 0
            while (index < text.length) {
                val hardEnd = minOf(index + maxChars, text.length)
                var end = hardEnd
                if (hardEnd < text.length) {
                    for (i in hardEnd downTo index + maxChars / 2) {
                        if (text[i - 1] in cjkBreakers) { end = i; break }
                    }
                }
                out.add(text.substring(index, end).trim())
                index = end
            }
            return out.filter { it.isNotEmpty() }
        }
        val out = mutableListOf<String>()
        var current = StringBuilder()
        for (word in text.split(" ")) {
            if (current.isEmpty()) {
                current.append(word)
            } else if (current.length + 1 + word.length <= maxChars) {
                current.append(' ').append(word)
            } else {
                out.add(current.toString())
                current = StringBuilder(word)
            }
        }
        if (current.isNotEmpty()) out.add(current.toString())
        return out
    }

    private val cjkBreakers = charArrayOf(
        '\u3002', '\uff01', '\uff1f', '\uff0c', '\u3001', '\uff1b', '\uff1a', '\u2026', '\u300d'
    )

    /**
     * True when a string contains cased letters. Callers use it to skip `uppercase()` for
     * scripts that have no letter case (Arabic, Hebrew, Han, kana, Hangul, Thai …), where the
     * transform is a no-op at best and mangles Latin brand names inside Arabic text at worst.
     */
    fun hasLetterCase(text: String): Boolean =
        text.any { it.isUpperCase() || it.isLowerCase() }

    /** Rough "words per minute" estimate so long captions can be timed better. */
    fun estimateDurationMs(text: String, wordsPerMinute: Int = 160): Long {
        val words = text.split(Regex("\\s+")).count { it.isNotBlank() }
        if (words == 0) return 900
        val ms = (words.toDouble() / wordsPerMinute * 60_000).toLong()
        return ms.coerceIn(900, 6500)
    }
}
