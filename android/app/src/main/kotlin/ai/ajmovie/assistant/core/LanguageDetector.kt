package ai.ajmovie.assistant.core

/**
 * Heuristic spoken-language detection.
 *
 * Two real strategies, no fake magic:
 *  1. Script detection — decisive for Arabic, Cyrillic, Han, Devanagari, Hangul, Greek,
 *     Hebrew, Thai, Bengali, Tamil... Unicode ranges are authoritative.
 *  2. Stop-word scoring for Latin-script languages (English, French, Spanish, German,
 *     Portuguese, Italian, Dutch, Indonesian, Turkish, Swahili, Yoruba, Hausa, Igbo...).
 *
 * Cloud providers can do better (Whisper returns a language), and when a provider result
 * is available it wins; this detector is the offline/free fallback and the tie-breaker for
 * the "Auto" source-language mode.
 */
object LanguageDetector {

    data class Result(val bcp47: String, val confidence: Float, val reason: String)

    private val stopWords: Map<String, List<String>> = mapOf(
        "en" to listOf("the", "and", "you", "that", "it's", "what", "this", "for", "have", "with", "was", "not", "don't", "there", "just"),
        "fr" to listOf("le", "les", "des", "et", "est", "vous", "nous", "que", "pas", "dans", "pour", "avec", "qui", "cette", "mais"),
        "es" to listOf("el", "los", "las", "que", "una", "por", "con", "pero", "para", "está", "como", "muy", "estoy", "tiene", "este"),
        "pt" to listOf("você", "não", "uma", "para", "com", "isso", "está", "muito", "obrigado", "então", "aqui", "agora", "também", "porque"),
        "de" to listOf("und", "der", "die", "das", "nicht", "ist", "ich", "sie", "wir", "mit", "aber", "auch", "dass", "noch", "wie"),
        "it" to listOf("che", "non", "per", "con", "una", "sono", "questo", "della", "anche", "come", "più", "molto", "essere", "bene"),
        "nl" to listOf("het", "een", "niet", "van", "dat", "wat", "maar", "ook", "voor", "met", "zijn", "weet", "goed", "hier"),
        "id" to listOf("yang", "dan", "tidak", "untuk", "dengan", "ini", "itu", "kamu", "saya", "dari", "akan", "bisa", "sudah"),
        "tr" to listOf("ve", "bir", "bu", "için", "ile", "değil", "çok", "ben", "sen", "ama", "daha", "gibi", "ne", "var"),
        "sw" to listOf("na", "ya", "kwa", "ni", "hii", "yake", "wewe", "mimi", "sana", "kwamba", "lakini", "sasa", "hapa"),
        "yo" to listOf("ni", "ati", "ṣe", "kí", "mo", "fun", "ọmọ", "bá", "jẹ", "nkan", "ọ", "ẹni", "bí", "sí", "kò"),
        "ha" to listOf("da", "na", "ka", "ba", "ya", "ne", "ce", "shi", "wannan", "yana", "muna", "kuma", "ba", "naka"),
        "ig" to listOf("na", "ka", "ọ", "nke", "ya", "m", "anyị", "gị", "ihe", "bụ", "nwere", "ya", "ebe", "ụfọdụ"),
        "sv" to listOf("och", "jag", "det", "att", "är", "för", "med", "inte", "som", "han", "hon", "vi", "kan"),
        "pl" to listOf("nie", "jest", "się", "tak", "jak", "ale", "dla", "tylko", "jestem", "bardzo", "może"),
        "vi" to listOf("và", "của", "không", "một", "những", "này", "được", "người", "trong", "với", "anh", "em"),
        "tl" to listOf("ang", "ng", "sa", "na", "ako", "ikaw", "hindi", "naman", "para", "kung", "siya", "tayo")
    )

    /** Languages whose script makes the answer unambiguous. */
    private val scriptRanges: List<Triple<CharRange, String, String>> = listOf(
        Triple('\u0600'..'\u06FF', "ar-SA", "Arabic script"),
        Triple('\u0750'..'\u077F', "ar-SA", "Arabic (supplement) script"),
        Triple('\u0400'..'\u04FF', "ru-RU", "Cyrillic script"),
        Triple('\u0590'..'\u05FF', "he-IL", "Hebrew script"),
        Triple('\u0370'..'\u03FF', "el-GR", "Greek script"),
        Triple('\u0900'..'\u097F', "hi-IN", "Devanagari script"),
        Triple('\u0980'..'\u09FF', "bn-BD", "Bengali script"),
        Triple('\u0B80'..'\u0BFF', "ta-IN", "Tamil script"),
        Triple('\u0C00'..'\u0C7F', "te-IN", "Telugu script"),
        Triple('\u0C80'..'\u0CFF', "kn-IN", "Kannada script"),
        Triple('\u0D00'..'\u0D7F', "ml-IN", "Malayalam script"),
        Triple('\u0E00'..'\u0E7F', "th-TH", "Thai script"),
        Triple('\u0E80'..'\u0EFF', "lo-LA", "Lao script"),
        Triple('\u1000'..'\u109F', "my-MM", "Myanmar script"),
        Triple('\u10A0'..'\u10FF', "ka-GE", "Georgian script"),
        Triple('\u0530'..'\u058F', "hy-AM", "Armenian script"),
        Triple('\u1100'..'\u11FF', "ko-KR", "Hangul script"),
        Triple('\u3130'..'\u318F', "ko-KR", "Hangul compatibility script"),
        Triple('\uAC00'..'\uD7AF', "ko-KR", "Hangul syllables"),
        Triple('\u3040'..'\u30FF', "ja-JP", "Kana script"),
        Triple('\u4E00'..'\u9FFF', "zh-CN", "Han script"),
        Triple('\uA980'..'\uA9DF', "pa-IN", "Javanese script")
    )

    /**
     * Detect from recognised text. [recentDeviceLanguage] tips the scales when the text
     * is ambiguous (only Latin characters, very few stop-words).
     */
    fun detect(text: String, recentDeviceLanguage: String? = null): Result {
        val cleaned = text.lowercase().filter { it.isLetter() || it == '\'' || it.isWhitespace() }
        if (cleaned.isBlank()) {
            return Result(recentDeviceLanguage ?: "en-US", 0.2f, "no text")
        }
        // 1) script evidence
        for ((range, code, reason) in scriptRanges) {
            val count = text.count { it in range }
            if (count >= maxOf(2, (text.length * 0.25).toInt())) {
                return Result(code, 0.95f, reason)
            }
        }
        // 2) stop-word scoring
        val tokens = cleaned.split(Regex("\\s+")).filter { it.isNotBlank() }
        if (tokens.isEmpty()) return Result(recentDeviceLanguage ?: "en-US", 0.2f, "no tokens")
        val scores = HashMap<String, Int>()
        for ((lang, words) in stopWords) {
            var score = 0
            for (t in tokens) {
                for (w in words) {
                    if (t == w) score += 3
                    else if (w.length > 3 && t.startsWith(w)) score += 1
                }
            }
            scores[lang] = score
        }
        val best = scores.maxByOrNull { it.value }
        if (best != null && best.value > 0) {
            val confidence = (best.value.toFloat() / (tokens.size * 2f)).coerceIn(0.35f, 0.92f)
            return Result(bcp47ForIso(best.key, recentDeviceLanguage), confidence, "stop-word score ${best.value}")
        }
        // 3) nothing conclusive
        return Result(recentDeviceLanguage ?: "en-US", 0.3f, "no distinctive markers")
    }

    private fun bcp47ForIso(iso: String, hint: String?): String {
        if (hint != null && LanguageCatalog.toIso(hint) == iso) return hint
        return LanguageCatalog.all.firstOrNull { it.iso == iso }?.code ?: iso
    }

    /** Fast yes/no used to decide whether translation is required. */
    fun sameLanguage(a: String?, b: String?): Boolean {
        if (a.isNullOrEmpty() || b.isNullOrEmpty()) return false
        return LanguageCatalog.toIso(a) == LanguageCatalog.toIso(b).substringBefore('-')
    }
}
