package ai.ajmovie.assistant.ai

import ai.ajmovie.assistant.core.ALog
import ai.ajmovie.assistant.core.LanguageCatalog
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicLong

/**
 * Translation front door used by the live caption engine and the library screens.
 *
 * Responsibilities:
 *  - in-memory + on-disk-free LRU cache (a film repeats lines constantly);
 *  - a single worker thread so bursts of captions never stampede a provider;
 *  - polite rate limiting for the free public API;
 *  - graceful degradation: chosen provider → MyMemory → offline glossary.
 */
class TranslationService(private val providers: List<Translator>) {

    private val executor = Executors.newSingleThreadExecutor { r ->
        Thread(r, "aj-translate").apply { isDaemon = true }
    }
    private val cache = object : LinkedHashMap<String, TranslationResult>(256, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, TranslationResult>?) =
            size > 400
    }
    private val lastRequestAt = AtomicLong(0)
    private val minIntervalMs = 220L

    fun translateAsync(
        text: String,
        sourceCode: String,
        targetCode: String,
        onResult: (TranslationResult) -> Unit
    ) {
        if (text.isBlank() || targetCode.isBlank()) return
        val src = LanguageCatalog.toIso(sourceCode)
        val dst = LanguageCatalog.toIso(targetCode)
        if (src.isNotEmpty() && src == dst) return
        val key = "$src|$dst|$text"
        synchronized(cache) { cache[key] }?.let {
            onResult(it)
            return
        }
        executor.execute {
            synchronized(cache) { cache[key] }?.let {
                onResult(it)
                return@execute
            }
            val result = runCatching { translateNow(text, sourceCode, targetCode) }
                .getOrElse {
                    ALog.e("Translate", "unexpected failure", it)
                    TranslationResult(text, "error", error = it.message)
                }
            if (result.error == null || !result.partial) {
                synchronized(cache) { cache[key] = result }
            }
            onResult(result)
        }
    }

    /** Blocking variant used by library/batch translation (never call on the main thread). */
    fun translateBlocking(text: String, sourceCode: String, targetCode: String): TranslationResult {
        val key = "${LanguageCatalog.toIso(sourceCode)}|${LanguageCatalog.toIso(targetCode)}|$text"
        synchronized(cache) { cache[key] }?.let { return it }
        val result = translateNow(text, sourceCode, targetCode)
        synchronized(cache) { cache[key] = result }
        return result
    }

    private fun translateNow(text: String, sourceCode: String, targetCode: String): TranslationResult {
        val errors = mutableListOf<String>()
        for (provider in providers) {
            if (provider is OfflineGlossaryTranslator && providers.size > 1) {
                // Only reached when everything else failed; handled below.
                continue
            }
            val wait = minIntervalMs - (System.currentTimeMillis() - lastRequestAt.get())
            if (wait > 0) runCatching { Thread.sleep(wait) }
            lastRequestAt.set(System.currentTimeMillis())
            val result = runCatching { provider.translate(text, sourceCode, targetCode) }
                .getOrElse { TranslationResult(text, provider.displayName, error = it.message) }
            if (result.error == null) return result
            errors.add("${provider.displayName}: ${result.error}")
            ALog.w("Translate", "${provider.displayName} failed: ${result.error}")
        }
        // Final fallback: bundled glossary so the user still sees something.
        val offline = OfflineGlossaryTranslator().translate(text, sourceCode, targetCode)
        return offline.copy(
            error = if (offline.partial) errors.joinToString(" · ").ifBlank { "offline fallback" } else null
        )
    }

    fun shutdown() {
        executor.shutdownNow()
        synchronized(cache) { cache.clear() }
    }

    companion object {
        /** Builds the fallback chain for the provider the user selected. */
        fun forSelection(
            selected: String,
            libreUrl: String,
            libreKey: String,
            openAiBase: String,
            openAiKey: String,
            chatModel: String,
            myMemoryEmail: String
        ): TranslationService {
            val chain = mutableListOf<Translator>()
            chain.add(
                TranslatorFactory.create(
                    selected, libreUrl, libreKey, openAiBase, openAiKey, chatModel, myMemoryEmail
                )
            )
            if (selected != "mymemory") chain.add(MyMemoryTranslator(myMemoryEmail))
            chain.add(OfflineGlossaryTranslator())
            return TranslationService(chain)
        }
    }
}
