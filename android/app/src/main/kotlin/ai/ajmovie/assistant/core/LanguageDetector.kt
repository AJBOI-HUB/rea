package ai.ajmovie.assistant.core

/**
 * Heuristic spoken-language detection.
 *
 * Three real strategies, no fake magic:
 *  1. Script detection — decisive for Arabic, Cyrillic, Han, Devanagari, Hangul, Greek,
 *     Hebrew, Thai, Bengali, Tamil… Unicode ranges are authoritative.
 *  2. Function-word scoring for Latin-script languages (English, French, Spanish, German,
 *     Portuguese, Italian, Dutch, Indonesian, Turkish, Swahili, Yoruba, Hausa, Igbo…), splitting
 *     hyphenated and elided forms so "allez-vous" votes for French and "aujourd'hui" too.
 *  3. Diacritic evidence as a tie-breaker (ñ → Spanish, ã/õ → Portuguese, ß → German,
 *     ğ/ş/ı → Turkish, ø → Nordic, ő/ű → Hungarian, ș/ț → Romanian…).
 *
 * Ties are broken deterministically — the language the engine was already listening for wins,
 * otherwise a fixed priority order does. Nothing is left to HashMap iteration order, which is
 * what used to make identical Spanish/Portuguese evidence resolve differently between runs.
 *
 * Cloud providers can do better (Whisper returns a language); when a provider reports one it
 * wins and this detector is only the offline/free fallback and the tie-breaker for auto mode.
 */
object LanguageDetector {

    data class Result(val bcp47: String, val confidence: Float, val reason: String)

    private val stopWords: Map<String, List<String>> = mapOf(
        "en" to listOf(
            "the", "and", "you", "that", "what", "this", "for", "have", "with", "was", "not",
            "there", "just", "they", "from", "your", "are", "his", "her", "but", "would",
            "going", "know", "think", "want", "well", "right", "yeah", "okay", "please"
        ),
        "fr" to listOf(
            "le", "les", "des", "et", "est", "vous", "nous", "que", "pas", "dans", "pour",
            "avec", "qui", "cette", "mais", "bonjour", "merci", "oui", "comment", "tout",
            "bien", "très", "encore", "jamais", "rien", "ici", "maintenant", "alors", "donc",
            "parce", "quand", "aujourd", "hui", "allez", "va", "moi", "toi", "son", "ses",
            "être", "avoir", "fait", "dire", "peut", "n'est", "c'est", "d'accord"
        ),
        "es" to listOf(
            "el", "los", "las", "que", "una", "por", "con", "pero", "para", "está", "como",
            "muy", "estoy", "tiene", "este", "dónde", "donde", "aquí", "ahora", "también",
            "porque", "bueno", "hola", "gracias", "sí", "nada", "nunca", "siempre", "qué",
            "cómo", "cuándo", "nosotros", "usted", "ustedes", "voy", "vas", "estamos", "hay"
        ),
        "pt" to listOf(
            "você", "não", "uma", "para", "com", "isso", "está", "muito", "obrigado", "então",
            "aqui", "agora", "também", "porque", "bom", "oi", "nada", "nunca", "sempre",
            "onde", "quando", "como", "nós", "eles", "elas", "estou", "vamos", "tem", "foi"
        ),
        "de" to listOf(
            "und", "der", "die", "das", "nicht", "ist", "ich", "sie", "wir", "mit", "aber",
            "auch", "dass", "noch", "wie", "haben", "werden", "können", "müssen", "jetzt",
            "sofort", "gut", "danke", "bitte", "was", "wo", "wann", "warum", "ein", "eine",
            "mein", "dein", "hier", "immer", "nie", "doch", "schon", "gehen", "kommen"
        ),
        "it" to listOf(
            "che", "non", "per", "con", "una", "sono", "questo", "della", "anche", "come",
            "più", "molto", "essere", "bene", "ciao", "grazie", "sì", "adesso", "perché",
            "quando", "dove", "noi", "loro", "mio", "tuo", "fare", "andare", "venire"
        ),
        "nl" to listOf(
            "het", "een", "niet", "van", "dat", "wat", "maar", "ook", "voor", "met", "zijn",
            "weet", "goed", "hier", "ik", "jij", "wij", "natuurlijk", "als", "dan", "nu"
        ),
        "id" to listOf(
            "yang", "dan", "tidak", "untuk", "dengan", "ini", "itu", "kamu", "saya", "dari",
            "akan", "bisa", "sudah", "apa", "kenapa", "bagaimana", "sekarang", "juga", "kita"
        ),
        "tr" to listOf(
            "ve", "bir", "bu", "için", "ile", "değil", "çok", "ben", "sen", "ama", "daha",
            "gibi", "ne", "var", "şimdi", "tamam", "nasıl", "neden", "nerede", "teşekkür"
        ),
        "sw" to listOf(
            "na", "ya", "kwa", "ni", "hii", "yake", "wewe", "mimi", "sana", "kwamba",
            "lakini", "sasa", "hapa", "vile", "nini", "kweli", "asante", "habari"
        ),
        "yo" to listOf(
            "ni", "ati", "ṣe", "kí", "mo", "fun", "ọmọ", "bá", "jẹ", "nkan", "ọ", "ẹni",
            "bí", "sí", "kò", "pe", "náà", "wọn", "ẹ̀", "rà", "lọ", "wá", "jẹ́", "ń"
        ),
        "ha" to listOf(
            "da", "na", "ka", "ba", "ya", "ne", "ce", "shi", "wannan", "yana", "muna",
            "kuma", "naka", "ina", "yaya", "me", "yasa", "madalla", "sannu"
        ),
        "ig" to listOf(
            "na", "ka", "ọ", "nke", "ya", "m", "anyị", "gị", "ihe", "bụ", "nwere", "ebe",
            "ụfọdụ", "gịnị", "maka", "ugbu", "a", "daalụ", "ndewo"
        ),
        "sv" to listOf(
            "och", "jag", "det", "att", "är", "för", "med", "inte", "som", "han", "hon",
            "vi", "kan", "nu", "här", "bra", "tack", "varför"
        ),
        "pl" to listOf(
            "nie", "jest", "się", "tak", "jak", "ale", "dla", "tylko", "jestem", "bardzo",
            "może", "teraz", "tutaj", "dziękuję", "proszę", "gdzie", "kiedy", "dlaczego"
        ),
        "vi" to listOf(
            "và", "của", "không", "một", "những", "này", "được", "người", "trong", "với",
            "anh", "em", "tôi", "bạn", "đi", "đến", "bây", "giờ", "cảm", "ơn"
        ),
        "tl" to listOf(
            "ang", "ng", "sa", "na", "ako", "ikaw", "hindi", "naman", "para", "kung",
            "siya", "tayo", "salamat", "kumusta", "bakit", "ngayon"
        )
    )

    /** Diacritics that strongly suggest one language (used only to break ties). */
    private val diacriticCues: Map<Char, String> = mapOf(
        'ñ' to "es", '¿' to "es", '¡' to "es",
        'ã' to "pt", 'õ' to "pt",
        'ß' to "de", 'ä' to "de", 'ö' to "de", 'ü' to "de",
        'ğ' to "tr", 'ş' to "tr", 'ı' to "tr",
        'ą' to "pl", 'ę' to "pl", 'ł' to "pl", 'ż' to "pl", 'ś' to "pl",
        'ő' to "hu", 'ű' to "hu",
        'ș' to "ro", 'ț' to "ro",
        'ě' to "cs", 'ř' to "cs", 'ů' to "cs",
        'ø' to "da", 'å' to "sv",
        'è' to "fr", 'ê' to "fr", 'œ' to "fr", 'à' to "fr", 'ù' to "fr"
    )

    /** Deterministic tie-break order; replaces relying on map iteration order. */
    private val priority = listOf(
        "en", "es", "fr", "pt", "de", "it", "nl", "tr", "sv", "pl", "id", "vi", "tl", "sw",
        "yo", "ha", "ig", "cs", "da", "no", "hu", "ro"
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
     * is ambiguous (only Latin characters, very few function words) or when two languages
     * score identically — which is the common case for short utterances.
     */
    fun detect(text: String, recentDeviceLanguage: String? = null): Result {
        val hintIso = recentDeviceLanguage?.let { LanguageCatalog.toIso(it) }?.substringBefore('-')
        val cleaned = text.lowercase().filter { it.isLetter() || it == '\'' || it == '-' || it.isWhitespace() }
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

        // 2) function-word scoring, splitting "allez-vous" and "aujourd'hui"
        val tokens = cleaned.split(Regex("[\\s\\-']+"))
            .map { it.trim() }
            .filter { it.isNotBlank() }
        if (tokens.isEmpty()) return Result(recentDeviceLanguage ?: "en-US", 0.2f, "no tokens")

        val scores = LinkedHashMap<String, Int>()
        stopWords.keys.forEach { scores[it] = 0 }
        for ((lang, words) in stopWords) {
            var score = 0
            for (token in tokens) {
                for (word in words) {
                    when {
                        token == word -> score += 3
                        word.length > 3 && token.startsWith(word) -> score += 1
                    }
                }
            }
            scores[lang] = score
        }

        // 3) diacritics break ties
        val diacriticScore = HashMap<String, Int>()
        for (ch in text.lowercase()) {
            val lang = diacriticCues[ch] ?: continue
            diacriticScore[lang] = (diacriticScore[lang] ?: 0) + 1
        }

        val best = scores.values.maxOrNull() ?: 0
        if (best == 0 && diacriticScore.isEmpty()) {
            return Result(recentDeviceLanguage ?: "en-US", 0.3f, "no distinctive markers")
        }

        // When no function word matched, only languages supported by diacritics are candidates —
        // otherwise every language ties at zero and the hint would win by accident.
        val candidates: MutableSet<String> = if (best > 0) {
            scores.filterValues { it == best }.keys.toMutableSet()
        } else {
            diacriticScore.keys.toMutableSet()
        }

        // Deterministic choice: the hint wins if it has the top score, then diacritic support,
        // then a fixed priority order.
        val chosen = when {
            hintIso != null && candidates.contains(hintIso) -> hintIso
            candidates.size == 1 -> candidates.first()
            else -> {
                val withDiacritics = candidates.filter { (diacriticScore[it] ?: 0) > 0 }
                val pool = withDiacritics.ifEmpty { candidates }
                pool.sortedBy { iso -> priority.indexOf(iso).let { if (it < 0) Int.MAX_VALUE else it } }
                    .firstOrNull() ?: candidates.first()
            }
        }

        val evidence = best + (diacriticScore[chosen] ?: 0)
        val confidence = (evidence.toFloat() / (tokens.size * 2f)).coerceIn(
            if (best > 0) 0.45f else 0.3f,
            0.92f
        )
        val reason = buildString {
            append("word score $best")
            val d = diacriticScore[chosen] ?: 0
            if (d > 0) append(", $d diacritic cue(s)")
            if (candidates.size > 1) append(", tie among ${candidates.joinToString("/")}")
        }
        return Result(bcp47ForIso(chosen, recentDeviceLanguage), confidence, reason)
    }

    private fun bcp47ForIso(iso: String, hint: String?): String {
        if (hint != null && LanguageCatalog.toIso(hint) == iso) return hint
        return LanguageCatalog.all.firstOrNull { it.iso == iso }?.code ?: iso
    }

    /** Fast yes/no used to decide whether translation is required. */
    fun sameLanguage(a: String?, b: String?): Boolean {
        if (a.isNullOrEmpty() || b.isNullOrEmpty()) return false
        return LanguageCatalog.toIso(a) == LanguageCatalog.toIso(b)
    }
}
