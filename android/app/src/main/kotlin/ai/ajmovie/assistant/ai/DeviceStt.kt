package ai.ajmovie.assistant.ai

import ai.ajmovie.assistant.core.ALog
import ai.ajmovie.assistant.core.LanguageCatalog
import ai.ajmovie.assistant.core.TextPolish
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer

/**
 * Android platform recognition, driven continuously.
 *
 * The platform recogniser is single-shot, so a caption session is a supervised loop:
 * every result/error schedules the next listen. Engine errors (busy/client) rebuild the
 * recogniser; language errors surface as fatal so the UI can tell the truth about what
 * the installed model can do.
 *
 * On Android 13+ an on-device recogniser is used when available, which is what makes the
 * "offline" promise real — otherwise the system default (possibly cloud) engine is used
 * and the UI says so.
 */
class DeviceStt(private val context: Context) : SttProvider {

    override val displayName: String = "Android on-device recogniser"

    private val main = Handler(Looper.getMainLooper())
    private var recognizer: SpeechRecognizer? = null
    private var callback: SttProvider.Callback? = null
    private var config: SttConfig? = null
    private var wantRunning = false
    private var paused = false
    private var restartAttempts = 0
    private var listening = false
    private var lastPartial = ""
    private var usingOnDevice = false
    private var consecutiveErrors = 0

    private val restartRunnable = Runnable { listenOnce() }

    override fun isRunning(): Boolean = wantRunning

    override fun setSubtitlesPaused(paused: Boolean) {
        this.paused = paused
        if (paused) {
            main.post {
                runCatching { recognizer?.cancel() }
                listening = false
            }
        } else if (wantRunning) {
            scheduleRestart(180)
        }
    }

    override fun start(config: SttConfig, callback: SttProvider.Callback) {
        this.config = config
        this.callback = callback
        this.wantRunning = true
        this.paused = false
        this.consecutiveErrors = 0
        this.restartAttempts = 0
        main.post {
            if (!SpeechRecognizer.isRecognitionAvailable(context)) {
                callback.onError(
                    "No speech recognition service is installed. Install/enable Google speech services, " +
                        "or switch to a cloud engine in Settings.",
                    true
                )
                wantRunning = false
                return@post
            }
            createRecognizer()
            listenOnce()
        }
    }

    private fun createRecognizer() {
        destroyRecognizer()
        val preferOnDevice = config?.preferOffline == true
        recognizer = if (preferOnDevice && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val onDeviceOk = runCatching { SpeechRecognizer.isOnDeviceRecognitionAvailable(context) }
                .getOrDefault(false)
            if (onDeviceOk) {
                usingOnDevice = true
                runCatching { SpeechRecognizer.createOnDeviceSpeechRecognizer(context) }
                    .getOrElse {
                        usingOnDevice = false
                        SpeechRecognizer.createSpeechRecognizer(context)
                    }
            } else {
                usingOnDevice = false
                SpeechRecognizer.createSpeechRecognizer(context)
            }
        } else {
            usingOnDevice = false
            SpeechRecognizer.createSpeechRecognizer(context)
        }
        recognizer?.setRecognitionListener(listener)
        val engine = if (usingOnDevice) "on-device" else "system default"
        callback?.onStatus("Listening ($engine engine)")
    }

    private fun buildIntent(): Intent {
        val cfg = config ?: SttConfig()
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, context.packageName)
        intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, cfg.preferOffline)
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1200L)
        intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1200L)
        if (!cfg.autoDetect && cfg.languageCode.isNotBlank()) {
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, cfg.languageCode)
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, cfg.languageCode)
        } else if (cfg.languageCode.isNotBlank()) {
            // Auto mode still needs a first guess; the detected language then sticks.
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, cfg.languageCode)
        }
        return intent
    }

    private fun listenOnce() {
        if (!wantRunning) return
        if (paused) return
        val rec = recognizer ?: run {
            createRecognizer()
            scheduleRestart(200)
            return
        }
        if (listening) return
        lastPartial = ""
        runCatching {
            rec.startListening(buildIntent())
            listening = true
        }.onFailure {
            ALog.w("DeviceStt", "startListening failed", it)
            listening = false
            scheduleRestart(500)
        }
    }

    private fun scheduleRestart(delayMs: Long) {
        if (!wantRunning) return
        main.removeCallbacks(restartRunnable)
        main.postDelayed(restartRunnable, delayMs)
    }

    private val listener = object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) {
            consecutiveErrors = 0
        }

        override fun onBeginningOfSpeech() {}

        override fun onRmsChanged(rmsdB: Float) {
            // rmsdB is roughly -2..10; normalise for the level meter.
            val level = ((rmsdB + 2f) / 12f).coerceIn(0f, 1f)
            callback?.onLevel(level)
        }

        override fun onBufferReceived(buffer: ByteArray?) {}

        override fun onEndOfSpeech() {
            listening = false
        }

        override fun onError(error: Int) {
            listening = false
            if (!wantRunning) return
            val cb = callback ?: return
            when (error) {
                SpeechRecognizer.ERROR_NO_MATCH,
                SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> {
                    scheduleRestart(120)
                }

                SpeechRecognizer.ERROR_RECOGNIZER_BUSY,
                SpeechRecognizer.ERROR_CLIENT -> {
                    consecutiveErrors++
                    if (consecutiveErrors > 3) {
                        main.post {
                            createRecognizer()
                            consecutiveErrors = 0
                        }
                        scheduleRestart(700)
                    } else {
                        runCatching { recognizer?.cancel() }
                        scheduleRestart(350)
                    }
                }

                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> {
                    wantRunning = false
                    cb.onError("Microphone permission is required for on-device subtitles.", true)
                }

                SpeechRecognizer.ERROR_NETWORK,
                SpeechRecognizer.ERROR_NETWORK_TIMEOUT,
                SpeechRecognizer.ERROR_SERVER -> {
                    cb.onStatus("Network error from the speech service — retrying")
                    restartAttempts++
                    scheduleRestart(minOf(6000L, 700L * restartAttempts))
                }

                12, 13 -> { // ERROR_LANGUAGE_NOT_SUPPORTED / ERROR_LANGUAGE_UNAVAILABLE
                    wantRunning = false
                    val lang = config?.languageCode ?: "?"
                    cb.onError(
                        "The installed recogniser does not support ${LanguageCatalog.label(lang)} ($lang). " +
                            "Open Language models to download it, or pick another language.",
                        true
                    )
                }

                else -> {
                    cb.onStatus("Recogniser error $error — restarting")
                    scheduleRestart(600)
                }
            }
        }

        override fun onResults(results: Bundle?) {
            listening = false
            if (!wantRunning) return
            val cb = callback ?: return
            val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                ?.firstOrNull { it.isNotBlank() }
            if (!text.isNullOrBlank()) {
                val merged = TextPolish.mergePartial(lastPartial, text)
                val lang = config?.languageCode
                cb.onFinal(merged, lang, System.currentTimeMillis())
            }
            lastPartial = ""
            scheduleRestart(90)
        }

        override fun onPartialResults(partialResults: Bundle?) {
            val cb = callback ?: return
            val text = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                ?.firstOrNull { it.isNotBlank() } ?: return
            val merged = TextPolish.mergePartial(lastPartial, text)
            lastPartial = merged
            cb.onPartial(merged)
        }

        override fun onEvent(eventType: Int, params: Bundle?) {}
    }

    override fun stop() {
        wantRunning = false
        paused = false
        main.post {
            main.removeCallbacks(restartRunnable)
            runCatching { recognizer?.cancel() }
            destroyRecognizer()
            listening = false
        }
    }

    private fun destroyRecognizer() {
        runCatching { recognizer?.destroy() }
        recognizer = null
    }

    override fun toString(): String = "DeviceStt(onDevice=$usingOnDevice)"
}
