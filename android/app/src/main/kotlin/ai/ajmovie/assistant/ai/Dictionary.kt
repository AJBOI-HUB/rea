package ai.ajmovie.assistant.ai

import ai.ajmovie.assistant.core.Glossary
import ai.ajmovie.assistant.net.Http
import org.json.JSONObject

/**
 * Tap-a-word lookup for the transcript and player.
 *
 * Free dictionary API (dictionaryapi.dev) for English definitions, bundled glossary as the
 * offline fallback, and the configured translator for word-level translation.
 */
class Dictionary(private val translationService: TranslationService) {

    data class Definition(
        val word: String,
        val partOfSpeech: String?,
        val text: String,
        val example: String?,
        val source: String
    )

    data class WordInfo(
        val word: String,
        val definitions: List<Definition>,
        val translation: String?,
        val translationProvider: String?,
        val offlineOnly: Boolean
    )

    fun lookup(word: String, targetLanguage: String?, translationLanguageLabel: String? = null): WordInfo {
        val cleaned = word.trim().trim('.', ',', '!', '?', ';', ':', '"', '\'', '(', ')')
        if (cleaned.isEmpty()) return WordInfo(word, emptyList(), null, null, true)

        val online = runCatching { fetchOnline(cleaned) }.getOrDefault(emptyList())
        val offlineDef = Glossary.define(cleaned)
        val definitions = if (online.isNotEmpty()) online else listOfNotNull(
            offlineDef?.let { Definition(cleaned, null, it, null, "AJ offline glossary") }
        )

        var translation: String? = null
        var provider: String? = null
        if (!targetLanguage.isNullOrBlank()) {
            val iso = targetLanguage.substringBefore('-').lowercase()
            Glossary.translateWord(cleaned, iso)?.let {
                translation = it
                provider = "Offline glossary"
            }
            if (translation == null) {
                val result = translationService.translateBlocking(cleaned, "en", targetLanguage)
                if (result.error == null && !result.partial) {
                    translation = result.text
                    provider = result.provider
                }
            }
        }
        return WordInfo(
            word = cleaned,
            definitions = definitions,
            translation = translation,
            translationProvider = provider,
            offlineOnly = online.isEmpty()
        )
    }

    private fun fetchOnline(word: String): List<Definition> {
        val res = Http.get("https://api.dictionaryapi.dev/api/v2/entries/en/" + java.net.URLEncoder.encode(word, "UTF-8"))
        if (!res.ok) return emptyList()
        val arr = runCatching { org.json.JSONArray(res.body) }.getOrNull() ?: return emptyList()
        val out = mutableListOf<Definition>()
        for (i in 0 until minOf(arr.length(), 2)) {
            val entry = arr.optJSONObject(i) ?: continue
            val meanings = entry.optJSONArray("meanings") ?: continue
            for (m in 0 until minOf(meanings.length(), 3)) {
                val meaning = meanings.optJSONObject(m) ?: continue
                val pos = meaning.optString("partOfSpeech")
                val defs = meaning.optJSONArray("definitions") ?: continue
                for (d in 0 until minOf(defs.length(), 2)) {
                    val def = defs.optJSONObject(d) ?: continue
                    val text = def.optString("definition")
                    if (text.isBlank()) continue
                    out.add(
                        Definition(
                            word = word,
                            partOfSpeech = pos.ifBlank { null },
                            text = text,
                            example = def.optString("example").ifBlank { null },
                            source = "dictionaryapi.dev"
                        )
                    )
                }
            }
        }
        return out.take(5)
    }

    /** Detects the tapped word from a click position on a TextView (real word tapping). */
    fun wordAt(text: CharSequence, offset: Int): String? {
        if (offset < 0 || offset >= text.length) return null
        var start = offset
        var end = offset
        while (start > 0 && (text[start - 1].isLetter() || text[start - 1] == '\'' || text[start - 1] == '-')) start--
        while (end < text.length && (text[end].isLetter() || text[end] == '\'' || text[end] == '-')) end++
        if (start == end) return null
        return text.subSequence(start, end).toString()
    }
}
