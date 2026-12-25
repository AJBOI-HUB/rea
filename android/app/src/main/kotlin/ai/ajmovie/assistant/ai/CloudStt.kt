package ai.ajmovie.assistant.ai

import ai.ajmovie.assistant.capture.AudioCaptureEngine
import ai.ajmovie.assistant.capture.WavEncoder
import ai.ajmovie.assistant.core.ALog
import ai.ajmovie.assistant.core.AudioSource
import ai.ajmovie.assistant.core.LanguageCatalog
import ai.ajmovie.assistant.core.LanguageDetector
import ai.ajmovie.assistant.net.Http
import android.content.Context
import org.json.JSONObject
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

/**
 * Bring-your-own-key cloud transcription for captured audio.
 *
 * Why this engine exists: `AudioRecord` PCM (needed for internal playback capture)
 * cannot be piped into the platform recogniser through public Android APIs. So internal
 * audio — and optional higher-accuracy microphone modes — go through an
 * OpenAI-compatible `/audio/transcriptions` endpoint (OpenAI, Groq, a self-hosted
 * whisper.cpp/faster-whisper server, LM Studio…). The endpoint, model and key are all
 * user-configurable; no vendor is hard-wired and no key ships with the app.
 */
class CloudStt(private val context: Context) : SttProvider {

    override val displayName: String = "Cloud transcription (BYO endpoint)"

    private var engine: AudioCaptureEngine? = null
    private var callback: SttProvider.Callback? = null
    private var config: SttConfig? = null
    private var running = false
    private var paused = false

    private val worker = Executors.newFixedThreadPool(2) { r ->
        Thread(r, "aj-cloud-stt").apply { isDaemon = true }
    }
    private val inFlight = AtomicInteger(0)
    private var lastLanguage: String? = null

    override fun isRunning(): Boolean = running

    override fun setSubtitlesPaused(paused: Boolean) {
        this.paused = paused
    }

    override fun start(config: SttConfig, callback: SttProvider.Callback) {
        if (running) return
        this.config = config
        this.callback = callback
        if (config.apiKey.isBlank()) {
            callback.onError(
                "Cloud transcription needs an API key. Add one in Settings → AI providers, " +
                    "or switch the engine to on-device and use microphone audio.",
                true
            )
            return
        }
        if (config.source == AudioSource.INTERNAL && config.projection == null) {
            callback.onError(
                "Internal audio needs screen-capture consent. Tap Start again and approve the prompt.",
                true
            )
            return
        }
        val capture = AudioCaptureEngine(context, config.source, config.projection)
        capture.setSegmentMs(config.segmentMs)
        val started = capture.start(object : AudioCaptureEngine.Listener {
            override fun onLevel(level: Float) {
                callback.onLevel(level)
            }

            override fun onSegment(pcm: ByteArray, segmentMs: Int) {
                if (paused) return
                dispatchSegment(pcm)
            }

            override fun onSilenceDetected(secondsSilent: Int) {
                if (config.source == AudioSource.INTERNAL) {
                    callback.onStatus(
                        "Silent for ${secondsSilent}s — this app may block internal audio capture " +
                            "(DRM / capture-disabled). Microphone mode still works."
                    )
                } else {
                    callback.onStatus("Waiting for dialogue…")
                }
            }

            override fun onCaptureError(message: String) {
                callback.onError(message, true)
            }
        })
        if (!started) return
        engine = capture
        running = true
        callback.onStatus(
            if (config.source == AudioSource.INTERNAL)
                "Capturing internal audio · ${config.model}"
            else "Listening to microphone · ${config.model}"
        )
    }

    private fun dispatchSegment(pcm: ByteArray) {
        val cfg = config ?: return
        val cb = callback ?: return
        if (inFlight.get() > 2) {
            ALog.w("CloudStt", "dropping segment, backend is behind")
            cb.onStatus("Backend busy — skipping a segment to keep captions live")
            return
        }
        inFlight.incrementAndGet()
        val wav = WavEncoder.wrap(pcm, 16_000, 1, 16)
        val capturedAt = System.currentTimeMillis()
        worker.execute {
            try {
                val response = transcribe(wav, cfg)
                if (response.isNullOrBlank()) {
                    cb.onStatus("No speech in last segment")
                } else {
                    val detected = if (cfg.autoDetect) {
                        lastLanguage ?: LanguageDetector.detect(response, cfg.languageCode).bcp47
                    } else cfg.languageCode
                    cb.onFinal(response, detected, capturedAt)
                }
            } catch (e: Exception) {
                ALog.e("CloudStt", "transcription failed", e)
                cb.onError("Transcription request failed: ${e.message}", false)
            } finally {
                inFlight.decrementAndGet()
            }
        }
    }

    private fun transcribe(wav: ByteArray, cfg: SttConfig): String? {
        val base = cfg.apiBaseUrl.trimEnd('/')
        if (base.isEmpty()) return null
        val url = "$base/audio/transcriptions"
        val fields = mutableMapOf(
            "model" to cfg.model,
            "response_format" to "json",
            "temperature" to "0"
        )
        if (!cfg.autoDetect && cfg.languageCode.isNotBlank()) {
            fields["language"] = LanguageCatalog.toProviderCode(cfg.languageCode)
        }
        if (cfg.promptHint.isNotBlank()) fields["prompt"] = cfg.promptHint

        callback?.onStatus("Transcribing ${cfg.segmentMs / 1000.0}s segment…")
        val res = Http.postMultipart(
            url = url,
            fields = fields,
            fileField = "file",
            fileName = "segment.wav",
            mimeType = "audio/wav",
            fileBytes = wav,
            headers = mapOf("Authorization" to "Bearer ${cfg.apiKey}")
        )
        if (!res.ok) {
            val json = res.json()
            val message = json?.optJSONObject("error")?.optString("message")
                ?: res.body.take(160)
            throw IllegalStateException("HTTP ${res.code}: $message")
        }
        val json = JSONObject(res.body)
        json.optString("language").takeIf { it.isNotBlank() }?.let { lastLanguage = it }
        return json.optString("text").trim().ifBlank { null }
    }

    override fun stop() {
        running = false
        engine?.stop()
        engine = null
        worker.shutdownNow()
        ALog.d("CloudStt", "stopped")
    }
}
