package ai.ajmovie.assistant.overlay

import ai.ajmovie.assistant.app.SessionController
import ai.ajmovie.assistant.core.AudioSource
import ai.ajmovie.assistant.core.EngineMode
import ai.ajmovie.assistant.core.EngineStatus
import ai.ajmovie.assistant.core.LanguageCatalog
import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.core.SecureStore
import ai.ajmovie.assistant.ui.Ui
import android.content.Context
import android.graphics.Color
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import kotlin.math.roundToInt

/**
 * The expanded floating control panel — the assistant's cockpit while a film is playing.
 *
 * Everything the brief asks for is here without ever leaving the movie: start/stop, audio
 * source, engine, languages (with in-panel picker), subtitle visibility, styling presets,
 * sync nudge, transcript access and export.
 */
class AssistantPanel(private val context: Context, private val host: Host) {

    interface Host {
        fun status(): EngineStatus
        fun toggleCaptions()
        fun closePanel()
        fun openApp(screen: String?)
        fun setAudioSource(source: AudioSource)
        fun setEngineMode(mode: EngineMode)
        fun setAutoDetect(enabled: Boolean)
        fun setSourceLanguage(code: String)
        fun setTargetLanguage(code: String)
        fun setSubtitlesVisible(visible: Boolean)
        fun applyStylePreset(preset: StylePreset)
        fun openStyleEditor()
        fun nudgeDelay(deltaMs: Long)
        fun saveTranscript(vtt: Boolean)
        fun openTranscript()
        fun beginReposition()
        fun requestInternalAudio()
        fun setRepositioning(active: Boolean)

        /** Draws a short scripted caption run over the current screen so the user can see it. */
        fun testCaptions()
    }

    enum class StylePreset(val label: String) {
        CINEMA("Cinema"),
        BOLD("Bold"),
        CLEAN("Clean"),
        CONTRAST("High contrast"),
        MINIMAL("Minimal")
    }

    val root = FrameLayout(context)
    private val scroll: ScrollView
    private val content: LinearLayout

    private var statusLabel: TextView? = null
    private var statusDot: View? = null
    private var levelMeter: Ui.LevelMeter? = null
    private var captionsLabel: TextView? = null
    private var primaryButton: TextView? = null
    private var errorBanner: LinearLayout? = null
    private var errorText: TextView? = null
    private var delayLabel: TextView? = null
    private var sourceValue: TextView? = null
    private var targetValue: TextView? = null
    private var visibleSwitch: android.widget.Switch? = null
    private var pickerActive = false

    init {
        root.setPadding(Ui.dp(context, 10f), Ui.dp(context, 10f), Ui.dp(context, 10f), Ui.dp(context, 10f))
        val shell = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            background = Ui.gradient(0xFF14101F.toInt(), 0xFF0B0B12.toInt(), Ui.dp(context, 24f)).apply {
                setStroke(Ui.dp(context, 1f), 0x33A78BFA)
            }
            setPadding(Ui.dp(context, 14f), Ui.dp(context, 12f), Ui.dp(context, 14f), Ui.dp(context, 12f))
        }
        content = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
        scroll = object : ScrollView(context) {
            override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
                val maxH = (resources.displayMetrics.heightPixels * 0.74f).toInt()
                val hSpec = MeasureSpec.makeMeasureSpec(maxH, MeasureSpec.AT_MOST)
                super.onMeasure(widthMeasureSpec, hSpec)
            }
        }
        scroll.isVerticalScrollBarEnabled = false
        scroll.overScrollMode = View.OVER_SCROLL_NEVER
        scroll.addView(content, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        shell.addView(scroll, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        root.addView(shell, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT))
        rebuild()
    }

    // ---------------------------------------------------------------- building
    fun rebuild() {
        pickerActive = false
        content.removeAllViews()
        errorBanner = null
        buildHeader()
        buildPrimary()
        buildStatusCard()
        buildErrorBanner()
        buildAudioSection()
        buildLanguageSection()
        buildSubtitleSection()
        buildTranscriptSection()
        buildFooter()
        refreshDynamic(host.status())
    }

    private fun buildHeader() {
        val row = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        row.addView(Ui.statusDot(Ui.PURPLE, 8f, context))
        row.addView(Ui.horizontalSpacer(context, 8f))
        row.addView(Ui.text(context, "AJ MOVIE AI", 13f, Ui.TEXT, Ui.FONT_MEDIUM).apply { letterSpacing = 0.12f })
        row.addView(View(context).apply { layoutParams = LinearLayout.LayoutParams(0, 1, 1f) })
        row.addView(Ui.iconButton(context, "▾", 30f) { host.closePanel() })
        row.addView(Ui.horizontalSpacer(context, 6f))
        row.addView(Ui.iconButton(context, "✕", 30f) {
            host.closePanel()
            host.openApp("home")
        })
        content.addView(row)
        content.addView(Ui.spacer(context, 12f))
    }

    private fun buildPrimary() {
        val button = Ui.pill(context, "Start subtitles", primary = true, onClick = { host.toggleCaptions() })
        primaryButton = button
        content.addView(button, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
        content.addView(Ui.spacer(context, 10f))
    }

    private fun buildStatusCard() {
        val card = Ui.card(context, 16f, 0xFF13131E.toInt())
        val top = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val dot = Ui.statusDot(Ui.TEXT_FAINT, 8f, context)
        statusDot = dot
        top.addView(dot)
        top.addView(Ui.horizontalSpacer(context, 8f))
        val label = Ui.text(context, "Idle", 12.5f, Ui.TEXT, Ui.FONT_MEDIUM)
        statusLabel = label
        top.addView(label, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        val counter = Ui.text(context, "0 captions", 10.5f, Ui.TEXT_FAINT, Ui.FONT_MONO, Gravity.END)
        captionsLabel = counter
        top.addView(counter)
        card.addView(top)
        val meter = Ui.LevelMeter(context)
        levelMeter = meter
        card.addView(meter, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, Ui.dp(context, 16f)).apply {
            topMargin = Ui.dp(context, 8f)
        })
        content.addView(card)
        content.addView(Ui.spacer(context, 10f))
    }

    private fun buildErrorBanner() {
        val banner = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            background = Ui.rounded(0x1FFBBF24, Ui.dp(context, 14f), 0x44FBBF24, Ui.dp(context, 1f))
            setPadding(Ui.dp(context, 12f), Ui.dp(context, 10f), Ui.dp(context, 12f), Ui.dp(context, 10f))
            visibility = View.GONE
        }
        val text = Ui.text(context, "", 12f, 0xFFFDE68A.toInt())
        errorText = text
        banner.addView(text)
        val actions = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.END
        }
        actions.addView(Ui.ghostButton(context, "Details", Ui.AMBER) { host.openApp("settings") })
        actions.addView(Ui.horizontalSpacer(context, 6f))
        actions.addView(Ui.ghostButton(context, "Fix", Ui.AMBER) { host.openApp("settings") })
        banner.addView(actions, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
            topMargin = Ui.dp(context, 8f)
        })
        errorBanner = banner
        content.addView(banner)
        val spacer = Ui.spacer(context, 10f)
        spacer.tag = "error_spacer"
        content.addView(spacer)
    }

    private fun section(title: String): LinearLayout {
        val card = Ui.card(context, 16f, 0xFF12121B.toInt())
        card.addView(Ui.sectionLabel(context, title))
        card.addView(Ui.spacer(context, 8f))
        content.addView(card)
        content.addView(Ui.spacer(context, 10f))
        return card
    }

    private fun buildAudioSection() {
        val card = section("Audio input")
        val sources = listOf("Microphone", "Internal audio")
        card.addView(
            Ui.segmented(
                context, sources,
                if (Prefs.audioSource == AudioSource.MIC) 0 else 1
            ) { index ->
                val target = if (index == 0) AudioSource.MIC else AudioSource.INTERNAL
                if (target == AudioSource.INTERNAL) host.requestInternalAudio() else host.setAudioSource(target)
            }
        )
        card.addView(Ui.spacer(context, 8f))
        val engines = listOf("On-device", "Cloud (BYO key)")
        card.addView(
            Ui.segmented(
                context, engines,
                if (Prefs.engineMode == EngineMode.DEVICE) 0 else 1
            ) { index ->
                host.setEngineMode(if (index == 0) EngineMode.DEVICE else EngineMode.CLOUD)
            }
        )
        val note = Ui.text(
            context,
            "Internal audio needs Android 10+ and a cloud transcription key — Android does not expose " +
                "captured playback audio to the on-device recogniser. Apps that block capture (most DRM " +
                "streams, Netflix) cannot be captured by any app on Android.",
            10.5f, Ui.TEXT_FAINT
        )
        card.addView(note, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
            topMargin = Ui.dp(context, 8f)
        })
    }

    private fun buildLanguageSection() {
        val card = section("Languages")
        val sourceRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, Ui.dp(context, 6f), 0, Ui.dp(context, 6f))
            isClickable = true
            background = Ui.ripple(Ui.rounded(0x00000000, Ui.dp(context, 10f)), 0x1AFFFFFF)
            setOnClickListener { showLanguagePicker(target = false) }
        }
        val srcLeft = Ui.column(context)
        srcLeft.addView(Ui.text(context, "Spoken language", 13.5f, Ui.TEXT, Ui.FONT_MEDIUM))
        srcLeft.addView(Ui.caption(context, if (Prefs.autoDetect) "Auto-detect" else "Fixed"))
        sourceRow.addView(srcLeft, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        val srcValue = Ui.text(context, LanguageCatalog.label(Prefs.sourceLang), 12.5f, Ui.BLUE, Ui.FONT_MEDIUM, Gravity.END)
        sourceValue = srcValue
        sourceRow.addView(srcValue)
        card.addView(sourceRow)
        card.addView(Ui.switchRow(
            context, "Auto-detect language", "Detects from the recognised speech", Prefs.autoDetect
        ) { host.setAutoDetect(it) })
        card.addView(Ui.divider(context, 0x14))
        val targetRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, Ui.dp(context, 6f), 0, Ui.dp(context, 6f))
            isClickable = true
            background = Ui.ripple(Ui.rounded(0x00000000, Ui.dp(context, 10f)), 0x1AFFFFFF)
            setOnClickListener { showLanguagePicker(target = true) }
        }
        val dstLeft = Ui.column(context)
        dstLeft.addView(Ui.text(context, "Translate to", 13.5f, Ui.TEXT, Ui.FONT_MEDIUM))
        dstLeft.addView(Ui.caption(context, if (Prefs.targetLang.isBlank()) "Translation off" else LanguageCatalog.label(Prefs.targetLang)))
        targetRow.addView(dstLeft, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        val dstValue = Ui.text(
            context,
            if (Prefs.targetLang.isBlank()) "Off" else LanguageCatalog.label(Prefs.targetLang),
            12.5f, Ui.PURPLE, Ui.FONT_MEDIUM, Gravity.END
        )
        targetValue = dstValue
        targetRow.addView(dstValue)
        card.addView(targetRow)
    }

    private fun buildSubtitleSection() {
        val card = section("Subtitles")
        val sw = Ui.switchRow(context, "Show subtitles", "Hide instantly without stopping", Prefs.subtitlesVisible) {
            host.setSubtitlesVisible(it)
        }
        visibleSwitch = sw.findViewWithTag<android.widget.Switch>("switch")
        card.addView(sw)
        card.addView(Ui.divider(context, 0x14))

        val delayRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val delayLeft = Ui.column(context)
        delayLeft.addView(Ui.text(context, "Sync offset", 13.5f, Ui.TEXT, Ui.FONT_MEDIUM))
        val delayValue = Ui.text(context, "", 12f, Ui.TEXT_DIM)
        delayLabel = delayValue
        delayLeft.addView(delayValue)
        delayRow.addView(delayLeft, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        delayRow.addView(Ui.chip(context, "−0.5s") { host.nudgeDelay(-500) })
        delayRow.addView(Ui.horizontalSpacer(context, 6f))
        delayRow.addView(Ui.chip(context, "+0.5s") { host.nudgeDelay(500) })
        card.addView(delayRow)
        card.addView(Ui.divider(context, 0x14))

        val presetRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        presetRow.addView(Ui.text(context, "Style", 13.5f, Ui.TEXT, Ui.FONT_MEDIUM))
        card.addView(presetRow)
        val chips = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
        }
        StylePreset.values().forEachIndexed { index, preset ->
            val chip = Ui.chip(context, preset.label) { host.applyStylePreset(preset) }
            val lp = LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT)
            if (index > 0) lp.leftMargin = Ui.dp(context, 6f)
            chips.addView(chip, lp)
        }
        card.addView(Ui.hScroll(context, chips), LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
            topMargin = Ui.dp(context, 8f)
        })
        val actions = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        actions.addView(Ui.ghostButton(context, "Move caption", Ui.BLUE) { host.beginReposition() })
        actions.addView(Ui.horizontalSpacer(context, 6f))
        actions.addView(Ui.ghostButton(context, "Test captions", Ui.GREEN) { host.testCaptions() })
        actions.addView(Ui.horizontalSpacer(context, 6f))
        actions.addView(Ui.ghostButton(context, "Full editor", Ui.PURPLE) { host.openStyleEditor() })
        card.addView(actions, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
            topMargin = Ui.dp(context, 10f)
        })
    }

    private fun buildTranscriptSection() {
        val card = section("Transcript")
        val row = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        row.addView(Ui.ghostButton(context, "Open transcript", Ui.BLUE) { host.openTranscript() })
        row.addView(Ui.horizontalSpacer(context, 6f))
        row.addView(Ui.ghostButton(context, "Save SRT", Ui.GREEN) { host.saveTranscript(false) })
        row.addView(Ui.horizontalSpacer(context, 6f))
        row.addView(Ui.ghostButton(context, "VTT", Ui.GREEN) { host.saveTranscript(true) })
        card.addView(row, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
        val count = SessionController.sessionTranscript().size
        card.addView(
            Ui.caption(context, "$count lines captured this session · tap any word in the transcript for a definition"),
            LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                topMargin = Ui.dp(context, 8f)
            }
        )
    }

    private fun buildFooter() {
        val row = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        row.addView(Ui.ghostButton(context, "Open AJ Movie AI", Ui.PURPLE) { host.openApp("home") })
        row.addView(View(context).apply { layoutParams = LinearLayout.LayoutParams(0, 1, 1f) })
        row.addView(Ui.ghostButton(context, "Stop assistant", Ui.RED) {
            host.closePanel()
            host.openApp(null)
        })
        content.addView(row)
    }

    // ------------------------------------------------------- language picker
    fun showLanguagePicker(target: Boolean) {
        pickerActive = true
        content.removeAllViews()
        val header = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        header.addView(Ui.iconButton(context, "←", 30f) { rebuild() })
        header.addView(Ui.horizontalSpacer(context, 8f))
        header.addView(
            Ui.text(
                context,
                if (target) "Translate to" else "Spoken language",
                13f, Ui.TEXT, Ui.FONT_MEDIUM
            )
        )
        content.addView(header)
        content.addView(Ui.spacer(context, 8f))

        if (target) {
            content.addView(Ui.chip(context, "No translation", Prefs.targetLang.isBlank()) {
                host.setTargetLanguage("")
                rebuild()
            })
            content.addView(Ui.spacer(context, 8f))
        } else {
            content.addView(Ui.chip(context, "Auto-detect", Prefs.autoDetect) {
                host.setAutoDetect(true)
                rebuild()
            })
            content.addView(Ui.spacer(context, 8f))
        }

        val list = if (target) LanguageCatalog.translationTargets() else LanguageCatalog.all
        list.sortedBy { it.englishName }.forEach { lang ->
            val row = LinearLayout(context).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(Ui.dp(context, 4f), Ui.dp(context, 10f), Ui.dp(context, 4f), Ui.dp(context, 10f))
                isClickable = true
                background = Ui.ripple(Ui.rounded(0x00000000, Ui.dp(context, 10f)), 0x1AFFFFFF)
                setOnClickListener {
                    if (target) host.setTargetLanguage(lang.code) else {
                        host.setAutoDetect(false)
                        host.setSourceLanguage(lang.code)
                    }
                    rebuild()
                }
            }
            val col = Ui.column(context)
            col.addView(Ui.text(context, lang.englishName, 13f, Ui.TEXT))
            col.addView(Ui.caption(context, "${lang.nativeName} · ${lang.script}"))
            row.addView(col, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
            if (!target) {
                val badge = Ui.text(
                    context,
                    if (lang.deviceStt) "on-device" else "cloud",
                    9.5f,
                    if (lang.deviceStt) Ui.GREEN else Ui.AMBER,
                    Ui.FONT_MONO
                )
                row.addView(badge)
            }
            content.addView(row)
        }
        content.addView(Ui.spacer(context, 10f))
        content.addView(
            Ui.caption(
                context,
                "“on-device” = the platform recogniser usually supports this language. " +
                    "Language models can report differently — check Language models in the app.",
                Ui.TEXT_FAINT
            )
        )
    }

    fun isShowingPicker(): Boolean = pickerActive

    // -------------------------------------------------------------- dynamic UI
    fun refreshDynamic(status: EngineStatus) {
        statusLabel?.text = when {
            status.error != null -> "Attention needed"
            status.running -> status.detail.ifBlank { "Listening…" }
            else -> "Idle · tap start"
        }
        statusDot?.background = Ui.rounded(
            when {
                status.error != null -> Ui.AMBER
                status.running -> Ui.GREEN
                else -> Ui.TEXT_FAINT
            },
            Ui.dp(context, 4f)
        )
        levelMeter?.setLevel(if (status.running) status.level else 0f)
        captionsLabel?.text = "${status.captionsThisSession} captions"
        primaryButton?.let { button ->
            button.text = if (status.running) "Stop subtitles" else "Start subtitles"
            button.background = Ui.ripple(
                if (status.running) Ui.gradient(0xFFB91C1C.toInt(), 0xFF7F1D1D.toInt(), Ui.dp(context, 30f))
                else Ui.gradient(Ui.PURPLE, Ui.BLUE, Ui.dp(context, 30f)),
                0x55FFFFFF
            )
        }
        delayLabel?.text = "Current: ${"%.1f".format(Prefs.delayMs / 1000.0)}s"
        sourceValue?.text =
            (if (Prefs.autoDetect) "Auto" else "") + " " + LanguageCatalog.label(Prefs.sourceLang)
        targetValue?.text = if (Prefs.targetLang.isBlank()) "Off" else LanguageCatalog.label(Prefs.targetLang)
        val banner = errorBanner
        if (banner != null) {
            if (status.error.isNullOrBlank()) {
                banner.visibility = View.GONE
            } else {
                banner.visibility = View.VISIBLE
                errorText?.text = status.error
            }
        }
        visibleSwitch?.isChecked = Prefs.subtitlesVisible
    }

    fun rebuildAfterPreferenceChange() {
        if (!pickerActive) rebuild()
    }

    companion object {
        fun presetStyle(preset: StylePreset): ai.ajmovie.assistant.core.SubtitleStyle {
            val base = Prefs.style
            return when (preset) {
                StylePreset.CINEMA -> base.copy(
                    fontFamily = "sans-serif-medium", fontSizeSp = 20f, textColor = Color.WHITE,
                    backgroundColor = Color.BLACK, backgroundAlpha = 135, outlineEnabled = true,
                    outlineWidth = 2.2f, shadowEnabled = true, maxLines = 3, cornerRadiusDp = 8f,
                    translationColor = 0xFFB9C6FF.toInt()
                )
                StylePreset.BOLD -> base.copy(
                    fontFamily = "sans-serif-black", fontSizeSp = 23f, textColor = Color.WHITE,
                    backgroundColor = Color.BLACK, backgroundAlpha = 0, outlineEnabled = true,
                    outlineWidth = 4f, shadowEnabled = true, maxLines = 2, translationColor = 0xFFFFE082.toInt()
                )
                StylePreset.CLEAN -> base.copy(
                    fontFamily = "sans-serif", fontSizeSp = 18f, textColor = 0xFFF8FAFC.toInt(),
                    backgroundColor = 0xFF0B0B12.toInt(), backgroundAlpha = 190, outlineEnabled = false,
                    shadowEnabled = false, cornerRadiusDp = 14f, maxLines = 3
                )
                StylePreset.CONTRAST -> base.copy(
                    fontFamily = "sans-serif-condensed", fontSizeSp = 21f, textColor = 0xFFFFFF00.toInt(),
                    backgroundColor = Color.BLACK, backgroundAlpha = 230, outlineEnabled = true,
                    outlineColor = Color.BLACK, outlineWidth = 3f, maxLines = 3,
                    translationColor = Color.WHITE
                )
                StylePreset.MINIMAL -> base.copy(
                    fontFamily = "sans-serif-light", fontSizeSp = 18f, textColor = Color.WHITE,
                    backgroundColor = Color.BLACK, backgroundAlpha = 0, outlineEnabled = true,
                    outlineWidth = 1.6f, shadowEnabled = true, maxLines = 2,
                    translationColor = 0xFF9BA0B4.toInt()
                )
            }
        }
    }
}
