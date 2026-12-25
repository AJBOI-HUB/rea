package ai.ajmovie.assistant.core

/** Where the assistant listens for film dialogue. */
enum class AudioSource {
    /** Device microphone — always available, works with any app, needs RECORD_AUDIO. */
    MIC,

    /** Internal playback audio via MediaProjection + AudioPlaybackCapture (Android 10+). */
    INTERNAL
}

/**
 * Which speech engine performs recognition.
 *
 * DEVICE — Android SpeechRecognizer (on-device model when installed, otherwise the
 *          system's default recogniser). Free, no account, can run offline.
 * CLOUD  — user-configured OpenAI-compatible transcription endpoint (bring your own key).
 *          Required for internal-audio capture because AudioRecord PCM cannot be fed to
 *          the platform recogniser through public APIs.
 */
enum class EngineMode { DEVICE, CLOUD }

enum class SubtitleMode { ORIGINAL, TRANSLATED, BOTH }

/** One caption line with timing, source text and (optional) translation. */
data class SubtitleCue(
    val startMs: Long,
    val endMs: Long,
    val text: String,
    val translation: String? = null,
    val lang: String? = null,
    val speaker: Int = 0,
    val id: Long = 0
) {
    fun endWithGrace(graceMs: Long): Long = maxOf(endMs, startMs + 800) + graceMs
}

/** A saved subtitle document (live session transcript or imported file). */
data class SubtitleTrack(
    val id: String,
    val title: String,
    val cues: List<SubtitleCue>,
    val createdAt: Long,
    val origin: String
)

/** Vertical anchoring for the subtitle layer. */
enum class SubtitleAnchor { TOP, MIDDLE, BOTTOM }

/**
 * Every visual knob the user can turn for captions.
 * Persisted as JSON so new fields degrade gracefully.
 */
data class SubtitleStyle(
    val fontFamily: String = "sans-serif-medium",
    val fontSizeSp: Float = 19f,
    val textColor: Int = 0xFFFFFFFF.toInt(),
    val translationColor: Int = 0xFFB9C6FF.toInt(),
    val backgroundColor: Int = 0xFF000000.toInt(),
    val backgroundAlpha: Int = 148,      // 0..255 applied on top of backgroundColor
    val outlineEnabled: Boolean = true,
    val outlineColor: Int = 0xFF000000.toInt(),
    val outlineWidth: Float = 2.2f,
    val shadowEnabled: Boolean = true,
    val cornerRadiusDp: Float = 10f,
    val paddingDp: Float = 9f,
    val anchor: SubtitleAnchor = SubtitleAnchor.BOTTOM,
    val offsetPercent: Float = 0.10f,     // margin from the anchor edge (0..0.45 of screen height)
    val textAlign: Int = 1,               // 0 left, 1 center, 2 right
    val maxLines: Int = 3,
    val mode: SubtitleMode = SubtitleMode.BOTH,
    val uppercaseTranslation: Boolean = false
)

/** Live state of the caption engine, mirrored into the overlay + notification. */
data class EngineStatus(
    val running: Boolean = false,
    val audioSource: AudioSource = AudioSource.MIC,
    val engineMode: EngineMode = EngineMode.DEVICE,
    val detail: String = "",
    val error: String? = null,
    val level: Float = 0f,
    val detectedLanguage: String? = null,
    val captionsThisSession: Int = 0
)

/** A local video the user opened recently. */
data class RecentVideo(
    val uri: String,
    val displayName: String,
    val lastPositionMs: Long,
    val durationMs: Long,
    val lastOpenedAt: Long
)

/** A saved subtitle file inside the app library. */
data class LibraryEntry(
    val id: String,
    val fileName: String,
    val title: String,
    val createdAt: Long,
    val cueCount: Int,
    val sourceLang: String?,
    val targetLang: String?
)
