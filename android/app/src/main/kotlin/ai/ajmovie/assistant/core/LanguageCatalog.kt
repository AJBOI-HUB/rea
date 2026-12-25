package ai.ajmovie.assistant.core

/**
 * Language registry used across the app.
 *
 * [deviceStt] reflects what the Android SpeechRecognizer can *typically* handle on a
 * modern Google-certified device. It is a hint, not a promise: real support depends on
 * the recogniser installed on the phone, so the Model Manager screen calls
 * `SpeechRecognizer.checkRecognitionSupport()` at runtime and reports the truth.
 *
 * [translate] marks languages the built-in translation providers can target.
 */
object LanguageCatalog {

    data class Lang(
        val code: String,          // BCP-47 tag used by the platform recogniser
        val iso: String,           // ISO-639-1 code used by translators
        val englishName: String,
        val nativeName: String,
        val deviceStt: Boolean,
        val translate: Boolean,
        val script: String
    )

    val all: List<Lang> = listOf(
        Lang("af-ZA", "af", "Afrikaans", "Afrikaans", false, true, "Latin"),
        Lang("am-ET", "am", "Amharic", "አማርኛ", false, false, "Ethiopic"),
        Lang("ar-SA", "ar", "Arabic", "العربية", true, true, "Arabic"),
        Lang("az-AZ", "az", "Azerbaijani", "Azərbaycan", false, true, "Latin"),
        Lang("be-BY", "be", "Belarusian", "Беларуская", false, true, "Cyrillic"),
        Lang("bg-BG", "bg", "Bulgarian", "Български", true, true, "Cyrillic"),
        Lang("bn-BD", "bn", "Bengali", "বাংলা", true, true, "Bengali"),
        Lang("ca-ES", "ca", "Catalan", "Català", false, true, "Latin"),
        Lang("cs-CZ", "cs", "Czech", "Čeština", true, true, "Latin"),
        Lang("da-DK", "da", "Danish", "Dansk", true, true, "Latin"),
        Lang("de-DE", "de", "German", "Deutsch", true, true, "Latin"),
        Lang("el-GR", "el", "Greek", "Ελληνικά", true, true, "Greek"),
        Lang("en-US", "en", "English (US)", "English", true, true, "Latin"),
        Lang("en-GB", "en", "English (UK)", "English", true, true, "Latin"),
        Lang("en-NG", "en", "English (Nigeria)", "English", true, true, "Latin"),
        Lang("es-ES", "es", "Spanish", "Español", true, true, "Latin"),
        Lang("es-MX", "es", "Spanish (Mexico)", "Español", true, true, "Latin"),
        Lang("et-EE", "et", "Estonian", "Eesti", false, true, "Latin"),
        Lang("eu-ES", "eu", "Basque", "Euskara", false, true, "Latin"),
        Lang("fa-IR", "fa", "Persian", "فارسی", true, true, "Arabic"),
        Lang("fi-FI", "fi", "Finnish", "Suomi", true, true, "Latin"),
        Lang("fil-PH", "tl", "Filipino", "Filipino", true, true, "Latin"),
        Lang("fr-FR", "fr", "French", "Français", true, true, "Latin"),
        Lang("gl-ES", "gl", "Galician", "Galego", false, true, "Latin"),
        Lang("gu-IN", "gu", "Gujarati", "ગુજરાતી", true, true, "Gujarati"),
        Lang("ha-NG", "ha", "Hausa", "Hausa", false, true, "Latin"),
        Lang("he-IL", "he", "Hebrew", "עברית", true, true, "Hebrew"),
        Lang("hi-IN", "hi", "Hindi", "हिन्दी", true, true, "Devanagari"),
        Lang("hr-HR", "hr", "Croatian", "Hrvatski", true, true, "Latin"),
        Lang("hu-HU", "hu", "Hungarian", "Magyar", true, true, "Latin"),
        Lang("hy-AM", "hy", "Armenian", "Հայերեն", false, true, "Armenian"),
        Lang("id-ID", "id", "Indonesian", "Bahasa Indonesia", true, true, "Latin"),
        Lang("ig-NG", "ig", "Igbo", "Igbo", false, true, "Latin"),
        Lang("is-IS", "is", "Icelandic", "Íslenska", false, true, "Latin"),
        Lang("it-IT", "it", "Italian", "Italiano", true, true, "Latin"),
        Lang("ja-JP", "ja", "Japanese", "日本語", true, true, "Japanese"),
        Lang("jv-ID", "jv", "Javanese", "Basa Jawa", true, true, "Latin"),
        Lang("ka-GE", "ka", "Georgian", "ქართული", false, true, "Georgian"),
        Lang("kk-KZ", "kk", "Kazakh", "Қазақша", false, true, "Cyrillic"),
        Lang("km-KH", "km", "Khmer", "ខ្មែរ", false, true, "Khmer"),
        Lang("kn-IN", "kn", "Kannada", "ಕನ್ನಡ", true, true, "Kannada"),
        Lang("ko-KR", "ko", "Korean", "한국어", true, true, "Hangul"),
        Lang("lo-LA", "lo", "Lao", "ລາວ", true, true, "Lao"),
        Lang("lt-LT", "lt", "Lithuanian", "Lietuvių", false, true, "Latin"),
        Lang("lv-LV", "lv", "Latvian", "Latviešu", false, true, "Latin"),
        Lang("mk-MK", "mk", "Macedonian", "Македонски", true, true, "Cyrillic"),
        Lang("ml-IN", "ml", "Malayalam", "മലയാളം", true, true, "Malayalam"),
        Lang("mn-MN", "mn", "Mongolian", "Монгол", false, true, "Cyrillic"),
        Lang("mr-IN", "mr", "Marathi", "मराठी", true, true, "Devanagari"),
        Lang("ms-MY", "ms", "Malay", "Bahasa Melayu", true, true, "Latin"),
        Lang("my-MM", "my", "Burmese", "မြန်မာ", true, true, "Myanmar"),
        Lang("ne-NP", "ne", "Nepali", "नेपाली", true, true, "Devanagari"),
        Lang("nl-NL", "nl", "Dutch", "Nederlands", true, true, "Latin"),
        Lang("no-NO", "no", "Norwegian", "Norsk", true, true, "Latin"),
        Lang("pa-IN", "pa", "Punjabi", "ਪੰਜਾਬੀ", true, true, "Gurmukhi"),
        Lang("pl-PL", "pl", "Polish", "Polski", true, true, "Latin"),
        Lang("pt-BR", "pt", "Portuguese (Brazil)", "Português", true, true, "Latin"),
        Lang("pt-PT", "pt", "Portuguese (Portugal)", "Português", true, true, "Latin"),
        Lang("ro-RO", "ro", "Romanian", "Română", true, true, "Latin"),
        Lang("ru-RU", "ru", "Russian", "Русский", true, true, "Cyrillic"),
        Lang("si-LK", "si", "Sinhala", "සිංහල", true, true, "Sinhala"),
        Lang("sk-SK", "sk", "Slovak", "Slovenčina", true, true, "Latin"),
        Lang("sl-SI", "sl", "Slovenian", "Slovenščina", true, true, "Latin"),
        Lang("sq-AL", "sq", "Albanian", "Shqip", false, true, "Latin"),
        Lang("sr-RS", "sr", "Serbian", "Српски", true, true, "Cyrillic"),
        Lang("su-ID", "su", "Sundanese", "Basa Sunda", true, true, "Latin"),
        Lang("sw-KE", "sw", "Swahili", "Kiswahili", true, true, "Latin"),
        Lang("sv-SE", "sv", "Swedish", "Svenska", true, true, "Latin"),
        Lang("sw-TZ", "sw", "Swahili (Tanzania)", "Kiswahili", true, true, "Latin"),
        Lang("ta-IN", "ta", "Tamil", "தமிழ்", true, true, "Tamil"),
        Lang("te-IN", "te", "Telugu", "తెలుగు", true, true, "Telugu"),
        Lang("th-TH", "th", "Thai", "ไทย", true, true, "Thai"),
        Lang("tr-TR", "tr", "Turkish", "Türkçe", true, true, "Latin"),
        Lang("uk-UA", "uk", "Ukrainian", "Українська", true, true, "Cyrillic"),
        Lang("ur-PK", "ur", "Urdu", "اردو", true, true, "Arabic"),
        Lang("uz-UZ", "uz", "Uzbek", "Oʻzbek", true, true, "Latin"),
        Lang("vi-VN", "vi", "Vietnamese", "Tiếng Việt", true, true, "Latin"),
        Lang("yo-NG", "yo", "Yoruba", "Yorùbá", false, true, "Latin"),
        Lang("zh-CN", "zh-CN", "Chinese (Simplified)", "简体中文", true, true, "Han"),
        Lang("zh-TW", "zh-TW", "Chinese (Traditional)", "繁體中文", true, true, "Han"),
        Lang("zu-ZA", "zu", "Zulu", "isiZulu", true, true, "Latin")
    )

    val byCode: Map<String, Lang> = all.associateBy { it.code }

    fun find(code: String?): Lang? {
        if (code.isNullOrEmpty()) return null
        byCode[code]?.let { return it }
        val iso = code.substringBefore('-').lowercase()
        return all.firstOrNull { it.iso.equals(code, true) }
            ?: all.firstOrNull { it.iso == iso }
            ?: all.firstOrNull { it.code.substringBefore('-').equals(iso, true) }
    }

    fun label(code: String?): String {
        val l = find(code) ?: return code ?: "Auto"
        return l.englishName
    }

    fun nativeLabel(code: String?): String = find(code)?.nativeName ?: code ?: "Auto"

    /** Languages we advertise for on-device recognition (verified again at runtime). */
    fun deviceSttLanguages(): List<Lang> = all.filter { it.deviceStt }

    fun translationTargets(): List<Lang> = all.filter { it.translate }

    // Translations managed by MyMemory use ISO-639-1 pairs, so map BCP-47 -> ISO.
    fun toIso(code: String): String = find(code)?.iso ?: code.substringBefore('-')

    // Whisper / OpenAI-style providers want plain ISO-639-1 (except Chinese variants).
    fun toProviderCode(code: String): String {
        val l = find(code) ?: return code
        return when {
            l.code == "zh-CN" -> "zh"
            l.code == "zh-TW" -> "zh"
            else -> l.iso
        }
    }

    fun display(code: String?, withNative: Boolean = true): String {
        val l = find(code) ?: return code ?: "Auto-detect"
        return if (withNative && l.nativeName != l.englishName) "${l.englishName} · ${l.nativeName}" else l.englishName
    }
}
