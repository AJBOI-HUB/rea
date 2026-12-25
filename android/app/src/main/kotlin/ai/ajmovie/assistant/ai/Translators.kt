package ai.ajmovie.assistant.ai

import ai.ajmovie.assistant.core.ALog
import ai.ajmovie.assistant.core.Glossary
import ai.ajmovie.assistant.core.LanguageCatalog
import ai.ajmovie.assistant.net.Http
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder

/**
 * Pluggable translation backends.
 *
 * Every implementation is free/no-key by default except the ones that are explicitly
 * BYO-key, which the UI labels. Nothing is hidden: if a provider needs an account, the
 * settings row says so and the app keeps working with the others.
 */
interface Translator {
    val id: String
    val displayName: String
    /** True when the provider needs a user-supplied API key. */
    val needsKey: Boolean
    fun translate(text: String, sourceCode: String, targetCode: String): TranslationResult
    fun translateBatch(texts: List<String>, sourceCode: String, targetCode: String): List<TranslationResult>
}

data class TranslationResult(
    val text: String,
    val provider: String,
    val partial: Boolean = false,
    val error: String? = null
)

/** Free public API, no key. Rate limited to ~1 req/s per IP; pass an email for more. */
class MyMemoryTranslator(private val email: String) : Translator {
    override val id = "mymemory"
    override val displayName = "MyMemory (free, no account)"
    override val needsKey = false

    override fun translate(text: String, sourceCode: String, targetCode: String): TranslationResult {
        val src = LanguageCatalog.toIso(sourceCode).ifBlank { "en" }
        val dst = LanguageCatalog.toIso(targetCode)
        if (src == dst) return TranslationResult(text, displayName)
        val pair = "$src|$dst"
        var url = "https://api.mymemory.translated.net/get?q=" +
            URLEncoder.encode(text.take(480), "UTF-8") + "&langpair=" + URLEncoder.encode(pair, "UTF-8")
        if (email.isNotBlank()) url += "&de=" + URLEncoder.encode(email, "UTF-8")
        val res = Http.get(url)
        if (!res.ok) return TranslationResult(text, displayName, error = res.describe())
        val json = res.json() ?: return TranslationResult(text, displayName, error = "unparseable response")
        val responseData = json.optJSONObject("responseData")
        val translated = responseData?.optString("translatedText")?.trim().orEmpty()
        val quota = json.optInt("responseStatus", 200)
        if (quota != 200 || translated.isBlank()) {
            val msg = json.optString("responseDetails").ifBlank { "no translation returned" }
            return TranslationResult(text, displayName, error = msg)
        }
        if (translated.equals(text, ignoreCase = true)) {
            // Same string back usually means the pair is unsupported.
            return TranslationResult(text, displayName, error = "provider returned source text unchanged")
        }
        return TranslationResult(unescapeHtml(translated), displayName)
    }

    override fun translateBatch(texts: List<String>, sourceCode: String, targetCode: String) =
        texts.map { translate(it, sourceCode, targetCode) }

    private fun unescapeHtml(s: String): String = s
        .replace("&quot;", "\"").replace("&#39;", "'").replace("&amp;", "&")
        .replace("&lt;", "<").replace("&gt;", ">")
}

/** LibreTranslate / Argos — self-hostable, works fully offline on your own network. */
class LibreTranslateTranslator(
    private val baseUrl: String,
    private val apiKey: String
) : Translator {
    override val id = "libretranslate"
    override val displayName = "LibreTranslate (self-hostable)"
    override val needsKey = false

    override fun translate(text: String, sourceCode: String, targetCode: String): TranslationResult {
        if (baseUrl.isBlank()) return TranslationResult(text, displayName, error = "no server URL configured")
        val body = JSONObject()
            .put("q", text)
            .put("source", LanguageCatalog.toIso(sourceCode).ifBlank { "auto" })
            .put("target", LanguageCatalog.toIso(targetCode))
            .put("format", "text")
        if (apiKey.isNotBlank()) body.put("api_key", apiKey)
        val res = Http.postJson(baseUrl.trimEnd('/') + "/translate", body)
        if (!res.ok) return TranslationResult(text, displayName, error = res.describe())
        val json = res.json() ?: return TranslationResult(text, displayName, error = "unparseable response")
        val out = json.optString("translatedText").trim()
        if (out.isBlank()) return TranslationResult(text, displayName, error = "empty translation")
        return TranslationResult(out, displayName)
    }

    override fun translateBatch(texts: List<String>, sourceCode: String, targetCode: String): List<TranslationResult> {
        if (texts.isEmpty()) return emptyList()
        if (baseUrl.isBlank()) return texts.map { TranslationResult(it, displayName, error = "no server URL configured") }
        // LibreTranslate supports a "q" array for batch requests.
        val body = JSONObject()
            .put("q", JSONArray(texts))
            .put("source", LanguageCatalog.toIso(sourceCode).ifBlank { "auto" })
            .put("target", LanguageCatalog.toIso(targetCode))
            .put("format", "text")
        if (apiKey.isNotBlank()) body.put("api_key", apiKey)
        val res = Http.postJson(baseUrl.trimEnd('/') + "/translate", body)
        if (!res.ok) return texts.map { translate(it, sourceCode, targetCode) }
        val json = res.json()
        val arr = json?.optJSONArray("translatedText")
        if (arr == null) return texts.map { translate(it, sourceCode, targetCode) }
        return texts.mapIndexed { i, original ->
            val out = runCatching { arr.getString(i) }.getOrNull()
            if (out.isNullOrBlank()) TranslationResult(original, displayName, error = "missing batch item")
            else TranslationResult(out, displayName)
        }
    }
}

/** Any OpenAI-compatible chat endpoint (OpenAI, Groq, OpenRouter, Ollama, LM Studio…). */
class OpenAiTranslator(
    private val baseUrl: String,
    private val apiKey: String,
    private val model: String
) : Translator {
    override val id = "openai"
    override val displayName = "OpenAI-compatible chat (BYO key)"
    override val needsKey = true

    override fun translate(text: String, sourceCode: String, targetCode: String): TranslationResult {
        if (baseUrl.isBlank() || apiKey.isBlank()) {
            return TranslationResult(text, displayName, error = "endpoint or API key missing")
        }
        val target = LanguageCatalog.label(targetCode)
        val body = JSONObject()
            .put("model", model)
            .put("temperature", 0.1)
            .put(
                "messages", JSONArray()
                    .put(JSONObject().put("role", "system").put("content", SYSTEM_PROMPT))
                    .put(
                        JSONObject().put("role", "user").put(
                            "content",
                            "Translate this movie subtitle line into $target. Reply with the translation only.\n\n$text"
                        )
                    )
            )
        val res = Http.postJson(
            baseUrl.trimEnd('/') + "/chat/completions", body,
            headers = mapOf("Authorization" to "Bearer $apiKey")
        )
        if (!res.ok) return TranslationResult(text, displayName, error = res.describe())
        val json = res.json() ?: return TranslationResult(text, displayName, error = "unparseable response")
        val content = json.optJSONArray("choices")?.optJSONObject(0)
            ?.optJSONObject("message")?.optString("content")?.trim()
        if (content.isNullOrBlank()) return TranslationResult(text, displayName, error = "empty completion")
        return TranslationResult(stripQuotes(content), displayName)
    }

    override fun translateBatch(texts: List<String>, sourceCode: String, targetCode: String) =
        texts.map { translate(it, sourceCode, targetCode) }

    private fun stripQuotes(s: String): String =
        s.removePrefix("\"").removeSuffix("\"").removePrefix("“").removeSuffix("”").trim()

    companion object {
        const val SYSTEM_PROMPT =
            "You are a professional film subtitle translator. Translate faithfully, keep the " +
                "register and idioms of the dialogue, never add commentary, never answer questions " +
                "contained in the text, output one line only."
    }
}

/**
 * Zero-network fallback: the bundled glossary. Always available, deliberately modest,
 * and honest about it via [TranslationResult.partial].
 */
class OfflineGlossaryTranslator : Translator {
    override val id = "offline"
    override val displayName = "Offline glossary (built-in)"
    override val needsKey = false

    override fun translate(text: String, sourceCode: String, targetCode: String): TranslationResult {
        val iso = LanguageCatalog.toIso(targetCode)
        val (translated, replaced) = Glossary.translateSentence(text, iso)
        return if (replaced == 0) {
            TranslationResult(text, displayName, partial = true, error = "no glossary entries in this line")
        } else {
            TranslationResult(translated, displayName, partial = true)
        }
    }

    override fun translateBatch(texts: List<String>, sourceCode: String, targetCode: String) =
        texts.map { translate(it, sourceCode, targetCode) }
}

/** Builds the provider the user selected, with sane fallbacks. */
object TranslatorFactory {
    fun create(
        id: String,
        libreUrl: String,
        libreKey: String,
        openAiBase: String,
        openAiKey: String,
        chatModel: String,
        myMemoryEmail: String
    ): Translator = when (id) {
        "libretranslate" -> LibreTranslateTranslator(libreUrl, libreKey)
        "openai" -> OpenAiTranslator(openAiBase, openAiKey, chatModel)
        "offline" -> OfflineGlossaryTranslator()
        else -> MyMemoryTranslator(myMemoryEmail)
    }
}
