package ai.ajmovie.assistant.core

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONObject

/**
 * Single source of truth for every persisted setting.
 *
 * Plain [SharedPreferences] is used deliberately: no third-party dependency, works on
 * every supported API level, and survives process death. Secrets are *not* stored here —
 * they go through [SecureStore].
 */
object Prefs {
    private const val FILE = "ajmovie_prefs"

    private lateinit var sp: SharedPreferences
    private val listeners = mutableListOf<() -> Unit>()

    // ---- language / engine ----
    const val KEY_SOURCE_LANG = "source_lang"          // BCP-47, "" = auto detect
    const val KEY_TARGET_LANG = "target_lang"          // BCP-47, "" = no translation
    const val KEY_AUTO_DETECT = "auto_detect"
    const val KEY_ENGINE_MODE = "engine_mode"          // DEVICE | CLOUD
    const val KEY_AUDIO_SOURCE = "audio_source"        // MIC | INTERNAL
    const val KEY_STYLE = "subtitle_style_json"
    const val KEY_DELAY_MS = "subtitle_delay_ms"
    const val KEY_ONBOARDED = "onboarded"
    const val KEY_AUTO_START_LAST = "auto_start_last"

    // ---- service / overlay ----
    const val KEY_BUBBLE_X = "bubble_x"
    const val KEY_BUBBLE_Y = "bubble_y"
    const val KEY_BUBBLE_SNAP_LEFT = "bubble_snap_left"
    const val KEY_PANEL_W = "panel_w"
    const val KEY_SUBTITLE_OFFSET_Y = "subtitle_offset_y"
    const val KEY_SUBTITLES_VISIBLE = "subtitles_visible"
    const val KEY_BATTERY_SAVER = "battery_saver"
    const val KEY_PAUSE_ON_SCREEN_OFF = "pause_screen_off"

    // ---- translation providers ----
    const val KEY_TRANSLATOR = "translator"            // mymemory | libretranslate | openai | offline
    const val KEY_LIBRE_URL = "libre_url"
    const val KEY_MYMEMORY_EMAIL = "mymemory_email"
    const val KEY_OPENAI_BASE = "openai_base"
    const val KEY_STT_MODEL = "stt_model"
    const val KEY_CHAT_MODEL = "chat_model"
    const val KEY_STT_SEGMENT_MS = "stt_segment_ms"

    // ---- library / recents ----
    const val KEY_RECENTS = "recents_json"
    const val KEY_LANG_PRESETS = "lang_presets_json"

    fun init(context: Context) {
        if (::sp.isInitialized) return
        sp = context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)
    }

    private fun prefs(): SharedPreferences {
        check(::sp.isInitialized) { "Prefs.init() must be called from Application.onCreate" }
        return sp
    }

    fun onChange(l: () -> Unit) {
        synchronized(listeners) { listeners.add(l) }
    }

    private fun notifyChanged() {
        val snapshot = synchronized(listeners) { listeners.toList() }
        snapshot.forEach { runCatching { it() } }
    }

    // ---------------------------------------------------------------- languages
    var sourceLang: String
        get() = prefs().getString(KEY_SOURCE_LANG, "en") ?: "en"
        set(v) = put { it.putString(KEY_SOURCE_LANG, v) }

    var targetLang: String
        get() = prefs().getString(KEY_TARGET_LANG, "") ?: ""
        set(v) = put { it.putString(KEY_TARGET_LANG, v) }

    var autoDetect: Boolean
        get() = prefs().getBoolean(KEY_AUTO_DETECT, true)
        set(v) = put { it.putBoolean(KEY_AUTO_DETECT, v) }

    var engineMode: EngineMode
        get() = runCatching { EngineMode.valueOf(prefs().getString(KEY_ENGINE_MODE, "DEVICE")!!) }
            .getOrDefault(EngineMode.DEVICE)
        set(v) = put { it.putString(KEY_ENGINE_MODE, v.name) }

    var audioSource: AudioSource
        get() = runCatching { AudioSource.valueOf(prefs().getString(KEY_AUDIO_SOURCE, "MIC")!!) }
            .getOrDefault(AudioSource.MIC)
        set(v) = put { it.putString(KEY_AUDIO_SOURCE, v.name) }

    var delayMs: Long
        get() = prefs().getLong(KEY_DELAY_MS, 0L)
        set(v) = put { it.putLong(KEY_DELAY_MS, v) }

    var onboarded: Boolean
        get() = prefs().getBoolean(KEY_ONBOARDED, false)
        set(v) = put { it.putBoolean(KEY_ONBOARDED, v) }

    var batterySaver: Boolean
        get() = prefs().getBoolean(KEY_BATTERY_SAVER, false)
        set(v) = put { it.putBoolean(KEY_BATTERY_SAVER, v) }

    var pauseOnScreenOff: Boolean
        get() = prefs().getBoolean(KEY_PAUSE_ON_SCREEN_OFF, true)
        set(v) = put { it.putBoolean(KEY_PAUSE_ON_SCREEN_OFF, v) }

    // ------------------------------------------------------------------- style
    var style: SubtitleStyle
        get() {
            val raw = prefs().getString(KEY_STYLE, null) ?: return SubtitleStyle()
            return runCatching { decodeStyle(JSONObject(raw)) }.getOrDefault(SubtitleStyle())
        }
        set(v) = put { it.putString(KEY_STYLE, encodeStyle(v).toString()) }

    var subtitlesVisible: Boolean
        get() = prefs().getBoolean(KEY_SUBTITLES_VISIBLE, true)
        set(v) = put { it.putBoolean(KEY_SUBTITLES_VISIBLE, v) }

    var subtitleOffsetY: Int
        get() = prefs().getInt(KEY_SUBTITLE_OFFSET_Y, 0)
        set(v) = put { it.putInt(KEY_SUBTITLE_OFFSET_Y, v) }

    // ----------------------------------------------------------------- overlay
    var bubbleX: Int
        get() = prefs().getInt(KEY_BUBBLE_X, -1)
        set(v) = put { it.putInt(KEY_BUBBLE_X, v) }

    var bubbleY: Int
        get() = prefs().getInt(KEY_BUBBLE_Y, -1)
        set(v) = put { it.putInt(KEY_BUBBLE_Y, v) }

    var panelWidthDp: Int
        get() = prefs().getInt(KEY_PANEL_W, 320)
        set(v) = put { it.putInt(KEY_PANEL_W, v) }

    // --------------------------------------------------------------- providers
    var translator: String
        get() = prefs().getString(KEY_TRANSLATOR, "mymemory") ?: "mymemory"
        set(v) = put { it.putString(KEY_TRANSLATOR, v) }

    var libreUrl: String
        get() = prefs().getString(KEY_LIBRE_URL, "https://libretranslate.com") ?: ""
        set(v) = put { it.putString(KEY_LIBRE_URL, v) }

    var myMemoryEmail: String
        get() = prefs().getString(KEY_MYMEMORY_EMAIL, "") ?: ""
        set(v) = put { it.putString(KEY_MYMEMORY_EMAIL, v) }

    var openAiBase: String
        get() = prefs().getString(KEY_OPENAI_BASE, "https://api.openai.com/v1") ?: ""
        set(v) = put { it.putString(KEY_OPENAI_BASE, v) }

    var sttModel: String
        get() = prefs().getString(KEY_STT_MODEL, "whisper-1") ?: "whisper-1"
        set(v) = put { it.putString(KEY_STT_MODEL, v) }

    var chatModel: String
        get() = prefs().getString(KEY_CHAT_MODEL, "gpt-4o-mini") ?: "gpt-4o-mini"
        set(v) = put { it.putString(KEY_CHAT_MODEL, v) }

    /** Length of each audio segment pushed to cloud STT (ms). */
    var sttSegmentMs: Int
        get() = prefs().getInt(KEY_STT_SEGMENT_MS, 4200)
        set(v) = put { it.putInt(KEY_STT_SEGMENT_MS, v) }

    // ------------------------------------------------------------------ recents
    fun recentVideos(): List<RecentVideo> {
        val raw = prefs().getString(KEY_RECENTS, null) ?: return emptyList()
        return runCatching {
            val arr = org.json.JSONArray(raw)
            (0 until arr.length()).map { i ->
                val o = arr.getJSONObject(i)
                RecentVideo(
                    uri = o.getString("uri"),
                    displayName = o.optString("name", "Video"),
                    lastPositionMs = o.optLong("pos", 0L),
                    durationMs = o.optLong("dur", 0L),
                    lastOpenedAt = o.optLong("at", 0L)
                )
            }
        }.getOrDefault(emptyList())
    }

    fun touchRecent(video: RecentVideo) {
        val existing = recentVideos().filterNot { it.uri == video.uri }
        val updated = (listOf(video) + existing).take(12)
        val arr = org.json.JSONArray()
        updated.forEach {
            arr.put(
                JSONObject()
                    .put("uri", it.uri)
                    .put("name", it.displayName)
                    .put("pos", it.lastPositionMs)
                    .put("dur", it.durationMs)
                    .put("at", it.lastOpenedAt)
            )
        }
        put { it.putString(KEY_RECENTS, arr.toString()) }
    }

    fun updateRecentProgress(uri: String, positionMs: Long, durationMs: Long): RecentVideo? {
        val list = recentVideos().toMutableList()
        val idx = list.indexOfFirst { it.uri == uri }
        if (idx < 0) return null
        val updated = list[idx].copy(lastPositionMs = positionMs, durationMs = durationMs, lastOpenedAt = System.currentTimeMillis())
        list[idx] = updated
        val arr = org.json.JSONArray()
        list.forEach {
            arr.put(
                JSONObject()
                    .put("uri", it.uri).put("name", it.displayName)
                    .put("pos", it.lastPositionMs).put("dur", it.durationMs).put("at", it.lastOpenedAt)
            )
        }
        put { it.putString(KEY_RECENTS, arr.toString()) }
        return updated
    }

    // ---------------------------------------------------------- language presets
    fun presets(): List<Triple<String, String, String>> {
        val raw = prefs().getString(KEY_LANG_PRESETS, null)
        if (raw == null) {
            return listOf(
                Triple("English → Arabic", "en", "ar"),
                Triple("English → French", "en", "fr"),
                Triple("English → Spanish", "en", "es"),
                Triple("English → Yoruba", "en", "yo")
            )
        }
        return runCatching {
            val arr = org.json.JSONArray(raw)
            (0 until arr.length()).map { i ->
                val o = arr.getJSONObject(i)
                Triple(o.getString("label"), o.getString("src"), o.getString("dst"))
            }
        }.getOrDefault(emptyList())
    }

    fun savePresets(list: List<Triple<String, String, String>>) {
        val arr = org.json.JSONArray()
        list.forEach { (label, src, dst) ->
            arr.put(JSONObject().put("label", label).put("src", src).put("dst", dst))
        }
        put { it.putString(KEY_LANG_PRESETS, arr.toString()) }
    }

    // ------------------------------------------------------------------ helpers
    private inline fun put(block: (SharedPreferences.Editor) -> Unit) {
        val e = prefs().edit()
        block(e)
        e.apply()
        notifyChanged()
    }

    fun resetAll() {
        prefs().edit().clear().apply()
        notifyChanged()
    }

    // ------------------------------------------------------- style (de)serialise
    fun encodeStyle(s: SubtitleStyle): JSONObject = JSONObject()
        .put("fontFamily", s.fontFamily)
        .put("fontSizeSp", s.fontSizeSp.toDouble())
        .put("textColor", s.textColor)
        .put("translationColor", s.translationColor)
        .put("backgroundColor", s.backgroundColor)
        .put("backgroundAlpha", s.backgroundAlpha)
        .put("outlineEnabled", s.outlineEnabled)
        .put("outlineColor", s.outlineColor)
        .put("outlineWidth", s.outlineWidth.toDouble())
        .put("shadowEnabled", s.shadowEnabled)
        .put("cornerRadiusDp", s.cornerRadiusDp.toDouble())
        .put("paddingDp", s.paddingDp.toDouble())
        .put("anchor", s.anchor.name)
        .put("offsetPercent", s.offsetPercent.toDouble())
        .put("textAlign", s.textAlign)
        .put("maxLines", s.maxLines)
        .put("mode", s.mode.name)
        .put("uppercaseTranslation", s.uppercaseTranslation)

    fun decodeStyle(o: JSONObject): SubtitleStyle {
        val d = SubtitleStyle()
        return SubtitleStyle(
            fontFamily = o.optString("fontFamily", d.fontFamily),
            fontSizeSp = o.optDouble("fontSizeSp", d.fontSizeSp.toDouble()).toFloat(),
            textColor = o.optInt("textColor", d.textColor),
            translationColor = o.optInt("translationColor", d.translationColor),
            backgroundColor = o.optInt("backgroundColor", d.backgroundColor),
            backgroundAlpha = o.optInt("backgroundAlpha", d.backgroundAlpha),
            outlineEnabled = o.optBoolean("outlineEnabled", d.outlineEnabled),
            outlineColor = o.optInt("outlineColor", d.outlineColor),
            outlineWidth = o.optDouble("outlineWidth", d.outlineWidth.toDouble()).toFloat(),
            shadowEnabled = o.optBoolean("shadowEnabled", d.shadowEnabled),
            cornerRadiusDp = o.optDouble("cornerRadiusDp", d.cornerRadiusDp.toDouble()).toFloat(),
            paddingDp = o.optDouble("paddingDp", d.paddingDp.toDouble()).toFloat(),
            anchor = runCatching { SubtitleAnchor.valueOf(o.optString("anchor", d.anchor.name)) }
                .getOrDefault(d.anchor),
            offsetPercent = o.optDouble("offsetPercent", d.offsetPercent.toDouble()).toFloat(),
            textAlign = o.optInt("textAlign", d.textAlign),
            maxLines = o.optInt("maxLines", d.maxLines),
            mode = runCatching { SubtitleMode.valueOf(o.optString("mode", d.mode.name)) }
                .getOrDefault(d.mode),
            uppercaseTranslation = o.optBoolean("uppercaseTranslation", d.uppercaseTranslation)
        )
    }
}
