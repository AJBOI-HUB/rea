package ai.ajmovie.assistant.app

import ai.ajmovie.assistant.ai.CloudStt
import ai.ajmovie.assistant.ai.DeviceStt
import ai.ajmovie.assistant.ai.SttConfig
import ai.ajmovie.assistant.ai.SttProvider
import ai.ajmovie.assistant.ai.TranslationResult
import ai.ajmovie.assistant.ai.TranslationService
import ai.ajmovie.assistant.core.ALog
import ai.ajmovie.assistant.core.AudioSource
import ai.ajmovie.assistant.core.CaptionAssembler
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

    private var assembler: CaptionAssembler? = null
    private var sessionStartedAt = 0L

    // Silence watchdog: a muted microphone (another app holding it, a background-start that
    // Android silently restricted, a broken input route) used to look exactly like "the
    // app does nothing". Track when audio last produced any energy.
    private var lastSignalAt = 0L
    private var silenceWarned = false
    private val watchdog = object : Runnable {
        override fun run() {
            if (!running.get()) return
            val silentFor = System.currentTimeMillis() - lastSignalAt
            if (Prefs.audioSource == AudioSource.MIC && silentFor > 7000L && !silenceWarned) {
                silenceWarned = true
                val msg = "Microphone has been silent for ${silentFor / 1000}s. Either nothing is " +
                    "playing, another app is holding the microphone, or Android blocked the " +
                    "microphone for a background start — open AJ Movie AI and press Start captions " +
                    "there, then go back to your film."
                ALog.w("Session", msg)
                publish(status.copy(error = msg, detail = "Microphone silent"))
            }
            main.postDelayed(this, 3000L)
        }
    }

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

    fun sessionTranscript(): List<SubtitleCue> = assembler?.transcript() ?: emptyList()

    fun sessionTrack(): SubtitleTrack? {
        val cues = sessionTranscript()
        if (cues.isEmpty()) return null
        return SubtitleTrack(
            id = "session_$sessionStartedAt",
            title = "Live session · ${java.text.SimpleDateFormat("d MMM HH:mm", java.util.Locale.getDefault()).format(java.util.Date(sessionStartedAt))}",
            cues = cues,
            createdAt = sessionStartedAt,
            origin = "live"
        )
    }

    fun clearTranscript() {
        assembler?.clear()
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
        assembler = CaptionAssembler(
            sessionStartMs = sessionStartedAt,
            sourceLanguage = { Prefs.sourceLang },
            targetLanguage = { Prefs.targetLang },
            autoDetect = { Prefs.autoDetect }
        )
        lastSignalAt = sessionStartedAt
        silenceWarned = false
        main.removeCallbacks(watchdog)
        main.postDelayed(watchdog, 3000L)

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
        main.removeCallbacks(watchdog)
        translator?.shutdown()
        translator = null
        publish(status.copy(running = false, detail = "Stopped", level = 0f, error = null))
        ALog.d("Session", "stopped, ${assembler?.cueCount() ?: 0} cues captured")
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
    private fun effectiveSourceLanguage(): String =
        assembler?.listenLanguage() ?: Prefs.sourceLang.ifBlank { "en-US" }

    private fun publish(newStatus: EngineStatus) {
        status = newStatus
        main.post { listeners.forEach { runCatching { it.onStatusChanged(newStatus) } } }
    }

    private val sttCallback = object : SttProvider.Callback {
        override fun onPartial(text: String) {
            val shown = assembler?.partial(text).orEmpty()
            if (shown.isBlank()) return
            lastSignalAt = System.currentTimeMillis()
            main.post { listeners.forEach { runCatching { it.onPartial(shown) } } }
        }

        override fun onFinal(text: String, languageCode: String?, capturedAtMs: Long) {
            lastSignalAt = System.currentTimeMillis()
            val engine = assembler ?: return
            val cue = engine.final(text, languageCode, capturedAtMs) ?: return
            val count = engine.cueCount()
            publish(
                status.copy(
                    captionsThisSession = count,
                    detail = "Live · $count captions",
                    detectedLanguage = engine.detectedLanguage,
                    level = status.level
                )
            )
            main.post { listeners.forEach { runCatching { it.onCue(cue) } } }

            if (engine.needsTranslation(cue)) {
                translator?.translateAsync(cue.text, cue.lang ?: Prefs.sourceLang, Prefs.targetLang) { result ->
                    applyTranslation(cue, result)
                }
            }
        }

        override fun onLevel(level: Float) {
            // Level updates are frequent; only mirror to listeners (overlay meter), not to
            // the full status object, to avoid spamming the UI.
            if (level > 0.03f) lastSignalAt = System.currentTimeMillis()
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
        val engine = assembler ?: return
        val updated = engine.withTranslation(cue, result.text, result.error)
        if (updated == null) {
            ALog.w("Session", "translation unavailable: ${result.error}")
            publish(status.copy(error = "Translation unavailable: ${result.error}"))
            return
        }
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
        sessionTranscript().forEach { cue ->
            val text = if (translated) cue.translation ?: cue.text else cue.text
            sb.append('[').append(ai.ajmovie.assistant.core.SubtitleFormats.fmtSrt(cue.startMs)).append("] ")
            sb.append(text).append('\n')
        }
        return sb.toString()
    }
}
