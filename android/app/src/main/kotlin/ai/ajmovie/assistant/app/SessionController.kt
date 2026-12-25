package ai.ajmovie.assistant.app

import ai.ajmovie.assistant.ai.CloudStt
import ai.ajmovie.assistant.ai.DeviceStt
import ai.ajmovie.assistant.ai.SttConfig
import ai.ajmovie.assistant.ai.SttProvider
import ai.ajmovie.assistant.ai.TranslationResult
import ai.ajmovie.assistant.ai.TranslationService
import ai.ajmovie.assistant.core.ALog
import ai.ajmovie.assistant.core.AudioSource
import ai.ajmovie.assistant.core.EngineMode
import ai.ajmovie.assistant.core.EngineStatus
import ai.ajmovie.assistant.core.LanguageCatalog
import ai.ajmovie.assistant.core.LanguageDetector
import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.core.SecureStore
import ai.ajmovie.assistant.core.SubtitleCue
import ai.ajmovie.assistant.core.SubtitleTrack
import ai.ajmovie.assistant.core.TextPolish
import android.content.Context
import android.media.projection.MediaProjection
import android.os.Handler
import android.os.Looper
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong

/**
 * The brain of the caption engine.
 *
 * Pipeline:  audio source → STT provider → cue builder → (async translator) →
 *            subtitle overlay + session transcript.
 *
 * A process-wide singleton because three components need the same state: the floating
 * service (owner of the lifecycle), the overlay windows (rendering) and MainActivity
 * (screens, transcript, export).
 */
object SessionController {

    interface Listener {
        fun onStatusChanged(status: EngineStatus)
        /** Fired for new cues and for the same cue when its translation arrives. */
        fun onCue(cue: SubtitleCue)
        fun onPartial(text: String)
    }

    private val main = Handler(Looper.getMainLooper())
    private val listeners = CopyOnWriteArrayList<Listener>()
    private val running = AtomicBoolean(false)
    private val cueSeq = AtomicLong(1)

    private var stt: SttProvider? = null
    private var translator: TranslationService? = null
    private var appContext: Context? = null

    private val sessionCues = CopyOnWriteArrayList<SubtitleCue>()
    private var sessionStartedAt = 0L
    private var lastDetectedLanguage: String? = null

    @Volatile private var status = EngineStatus()

    val currentStatus: EngineStatus get() = status
    val isRunning: Boolean get() = running.get()
    val sessionStartEpochMs: Long get() = sessionStartedAt

    fun addListener(l: Listener) {
        listeners.addIfAbsent(l)
        l.onStatusChanged(status)
    }

    fun removeListener(l: Listener) {
        listeners.remove(l)
    }

    fun statusSnapshot(): EngineStatus = status

    fun sessionTranscript(): List<SubtitleCue> = sessionCues.toList()

    fun sessionTrack(): SubtitleTrack? {
        if (sessionCues.isEmpty()) return null
        return SubtitleTrack(
            id = "session_$sessionStartedAt",
            title = "Live session · ${java.text.SimpleDateFormat("d MMM HH:mm", java.util.Locale.getDefault()).format(java.util.Date(sessionStartedAt))}",
            cues = sessionCues.toList(),
            createdAt = sessionStartedAt,
            origin = "live"
        )
    }

    fun clearTranscript() {
        sessionCues.clear()
        cueSeq.set(1)
    }

    // ---------------------------------------------------------------- lifecycle
    fun start(context: Context, projection: MediaProjection?): Boolean {
        if (running.get()) {
            ALog.d("Session", "start ignored, already running")
            return true
        }
        appContext = context.applicationContext
        val ctx = appContext ?: return false
        sessionStartedAt = System.currentTimeMillis()
        lastDetectedLanguage = null
        clearTranscript()

        val source = Prefs.audioSource
        var engineMode = Prefs.engineMode

        // Internal audio can only be recognised by our own pipeline (cloud engine).
        if (source == AudioSource.INTERNAL && engineMode == EngineMode.DEVICE) {
            engineMode = EngineMode.CLOUD
            ALog.w("Session", "internal audio selected — forcing cloud engine (platform API limit)")
        }

        val apiKey = SecureStore.get(ctx, SecureStore.KEY_OPENAI)
        val config = SttConfig(
            languageCode = effectiveSourceLanguage(),
            autoDetect = Prefs.autoDetect,
            preferOffline = engineMode == EngineMode.DEVICE,
            source = source,
            projection = projection,
            segmentMs = Prefs.sttSegmentMs,
            apiBaseUrl = Prefs.openAiBase,
            apiKey = apiKey,
            model = Prefs.sttModel
        )

        translator?.shutdown()
        translator = TranslationService.forSelection(
            selected = Prefs.translator,
            libreUrl = Prefs.libreUrl,
            libreKey = SecureStore.get(ctx, SecureStore.KEY_LIBRE),
            openAiBase = Prefs.openAiBase,
            openAiKey = apiKey,
            chatModel = Prefs.chatModel,
            myMemoryEmail = Prefs.myMemoryEmail
        )

        if (source == AudioSource.INTERNAL && apiKey.isBlank()) {
            publish(
                status.copy(
                    running = false,
                    audioSource = source,
                    engineMode = engineMode,
                    detail = "Internal audio needs a transcription key",
                    error = "Internal audio capture requires a cloud transcription endpoint + key " +
                        "(Settings → AI providers), because Android does not allow feeding captured " +
                        "playback audio to the on-device recogniser. You can also switch to Microphone mode."
                )
            )
            return false
        }

        val provider: SttProvider = if (engineMode == EngineMode.CLOUD) {
            CloudStt(ctx)
        } else {
            DeviceStt(ctx)
        }
        stt = provider
        running.set(true)
        publish(
            status.copy(
                running = true,
                audioSource = source,
                engineMode = engineMode,
                detail = "Starting ${provider.displayName}…",
                error = null,
                captionsThisSession = 0
            )
        )
        ALog.d("Session", "start source=$source mode=$engineMode lang=${config.languageCode} auto=${config.autoDetect}")
        provider.start(config, sttCallback)
        return true
    }

    fun stop() {
        if (!running.get() && stt == null) {
            publish(status.copy(running = false, detail = "Idle", level = 0f))
            return
        }
        runCatching { stt?.stop() }
        stt = null
        running.set(false)
        translator?.shutdown()
        translator = null
        publish(status.copy(running = false, detail = "Stopped", level = 0f, error = null))
        ALog.d("Session", "stopped, ${sessionCues.size} cues captured")
    }

    fun setSubtitlesPaused(paused: Boolean) {
        stt?.setSubtitlesPaused(paused)
        publish(status.copy(detail = if (paused) "Caption updates paused" else status.detail))
    }

    /** Applies a language change mid-session by restarting the recogniser. */
    fun restartWithCurrentSettings(context: Context, projection: MediaProjection?) {
        val wasRunning = running.get()
        if (!wasRunning) return
        stop()
        main.postDelayed({ start(context, projection) }, 250)
    }

    // ------------------------------------------------------------------ helpers
    private fun effectiveSourceLanguage(): String {
        val configured = Prefs.sourceLang
        if (Prefs.autoDetect && lastDetectedLanguage != null) return lastDetectedLanguage!!
        return configured.ifBlank { "en-US" }
    }

    private fun publish(newStatus: EngineStatus) {
        status = newStatus
        main.post { listeners.forEach { runCatching { it.onStatusChanged(newStatus) } } }
    }

    private val sttCallback = object : SttProvider.Callback {
        override fun onPartial(text: String) {
            main.post {
                val polished = TextPolish.tidySentence(text, Prefs.sourceLang)
                listeners.forEach { runCatching { it.onPartial(polished) } }
            }
        }

        override fun onFinal(text: String, languageCode: String?, capturedAtMs: Long) {
            if (text.isBlank()) return
            val sourceLang = languageCode ?: Prefs.sourceLang
            if (Prefs.autoDetect) {
                val detected = LanguageDetector.detect(text, sourceLang)
                lastDetectedLanguage = detected.bcp47
                publish(status.copy(detectedLanguage = detected.bcp47))
            }
            val polished = TextPolish.tidySentence(text, sourceLang)
            val endMs = (capturedAtMs - sessionStartedAt).coerceAtLeast(0)
            val durationMs = TextPolish.estimateDurationMs(polished)
            val cue = SubtitleCue(
                id = cueSeq.getAndIncrement(),
                startMs = (endMs - durationMs).coerceAtLeast(0),
                endMs = endMs,
                text = polished,
                translation = null,
                lang = lastDetectedLanguage ?: sourceLang
            )
            sessionCues.add(cue)
            publish(
                status.copy(
                    captionsThisSession = sessionCues.size,
                    detail = "Live · ${sessionCues.size} captions",
                    level = status.level
                )
            )
            main.post { listeners.forEach { runCatching { it.onCue(cue) } } }

            val target = Prefs.targetLang
            if (target.isNotBlank() && !LanguageDetector.sameLanguage(cue.lang, target)) {
                translator?.translateAsync(polished, cue.lang ?: sourceLang, target) { result ->
                    applyTranslation(cue, result)
                }
            }
        }

        override fun onLevel(level: Float) {
            // Level updates are frequent; only mirror to listeners (overlay meter), not to
            // the full status object, to avoid spamming the UI.
            status = status.copy(level = level)
            main.post { listeners.forEach { runCatching { it.onStatusChanged(status) } } }
        }

        override fun onStatus(detail: String) {
            publish(status.copy(detail = detail, error = null))
        }

        override fun onError(message: String, fatal: Boolean) {
            ALog.w("Session", "engine error fatal=$fatal :: $message")
            if (fatal) {
                running.set(false)
                runCatching { stt?.stop() }
                stt = null
                publish(status.copy(running = false, error = message, detail = "Stopped: engine error", level = 0f))
            } else {
                publish(status.copy(error = message, detail = message))
            }
        }
    }

    private fun applyTranslation(cue: SubtitleCue, result: TranslationResult) {
        val updated = cue.copy(
            translation = if (result.error == null || !result.text.equals(cue.text, true)) result.text else null
        )
        if (updated.translation == null) {
            ALog.w("Session", "translation unavailable: ${result.error}")
            publish(status.copy(error = "Translation unavailable: ${result.error}"))
            return
        }
        val idx = sessionCues.indexOfFirst { it.id == cue.id }
        if (idx >= 0) sessionCues[idx] = updated
        main.post { listeners.forEach { runCatching { it.onCue(updated) } } }
    }

    // ------------------------------------------------------------------ export
    fun transcriptText(translated: Boolean = false): String {
        val sb = StringBuilder()
        sb.append("AJ Movie AI — live transcript\n")
        sb.append("Source: ${LanguageCatalog.display(status.audioSource.name, false)} · ")
        sb.append("${status.audioSource.name} · ")
        sb.append(java.text.SimpleDateFormat("yyyy-MM-dd HH:mm", java.util.Locale.getDefault()).format(java.util.Date(sessionStartedAt)))
        sb.append("\n\n")
        sessionCues.forEach { cue ->
            val text = if (translated) cue.translation ?: cue.text else cue.text
            sb.append('[').append(ai.ajmovie.assistant.core.SubtitleFormats.fmtSrt(cue.startMs)).append("] ")
            sb.append(text).append('\n')
        }
        return sb.toString()
    }
}
