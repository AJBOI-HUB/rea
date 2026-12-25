package ai.ajmovie.assistant.ai

import ai.ajmovie.assistant.core.AudioSource
import android.media.projection.MediaProjection

/** Configuration handed to a speech engine when a caption session starts. */
data class SttConfig(
    val languageCode: String = "en-US",
    val autoDetect: Boolean = true,
    val preferOffline: Boolean = true,
    val source: AudioSource = AudioSource.MIC,
    val projection: MediaProjection? = null,
    val segmentMs: Int = 4200,
    val apiBaseUrl: String = "https://api.openai.com/v1",
    val apiKey: String = "",
    val model: String = "whisper-1",
    val promptHint: String = "Movie dialogue. Use natural punctuation and capitalisation."
)

/**
 * Contract every recognition backend implements. Implementations must be safe to call
 * only from the main thread for [start]/[stop]; callbacks may arrive on any thread.
 */
interface SttProvider {

    interface Callback {
        /** In-flight hypothesis (device recogniser only). */
        fun onPartial(text: String)

        /** A completed utterance. [capturedAtMs] is the wall-clock time the segment ended. */
        fun onFinal(text: String, languageCode: String?, capturedAtMs: Long)

        /** 0..1 audio level for the meter. */
        fun onLevel(level: Float)

        /** Human readable engine state ("Listening…", "Uploading 4.2 s…"). */
        fun onStatus(detail: String)

        /**
         * A recoverable or fatal problem. [fatal] means the engine stopped and the user
         * must intervene (missing permission, unsupported language).
         */
        fun onError(message: String, fatal: Boolean)
    }

    val displayName: String

    fun start(config: SttConfig, callback: Callback)

    fun stop()

    fun setSubtitlesPaused(paused: Boolean)

    fun isRunning(): Boolean
}
