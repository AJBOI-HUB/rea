package ai.ajmovie.assistant.ui.screens

import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.core.SubtitleAnchor
import ai.ajmovie.assistant.core.SubtitleCue
import ai.ajmovie.assistant.core.SubtitleMode
import ai.ajmovie.assistant.core.SubtitleStyle
import ai.ajmovie.assistant.overlay.SubtitleCanvas
import ai.ajmovie.assistant.ui.MainActivity
import ai.ajmovie.assistant.ui.Parts
import ai.ajmovie.assistant.ui.Ui
import android.graphics.Color
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView

/** Full subtitle designer with a live preview drawn by the same renderer the overlay uses. */
object StyleScreen {

    private val textColors = listOf(
        Color.WHITE, 0xFFFFFF00.toInt(), 0xFF7DF9FF.toInt(), 0xFFFFB6C1.toInt(),
        0xFFB9F6CA.toInt(), 0xFFFFD54F.toInt(), 0xFFE1BEE7.toInt(), 0xFF9BE7FF.toInt()
    )
    private val bgColors = listOf(
        Color.BLACK, 0xFF101018.toInt(), 0xFF1B1033.toInt(), 0xFF03202B.toInt(), 0xFF2A0F12.toInt(), 0xFFFFFFFF.toInt()
    )
    private val fonts = listOf(
        "sans-serif-medium" to "Sans",
        "sans-serif" to "Regular",
        "sans-serif-light" to "Light",
        "sans-serif-black" to "Black",
        "sans-serif-condensed" to "Condensed",
        "serif" to "Serif",
        "monospace" to "Mono"
    )

    fun build(activity: MainActivity): View {
        val page = Parts.page(activity)
        page.addView(
            Parts.appBar(
                activity, "Subtitle style", "Live preview — every change applies to the floating layer",
                onBack = { activity.goBack() },
                trailing = Ui.ghostButton(activity, "Reset", Ui.RED) {
                    Prefs.style = SubtitleStyle()
                    activity.refresh()
                }
            )
        )
        page.addView(Ui.spacer(activity, 14f))

        // ------------------------------------------------------------- preview
        val previewCard = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            background = Ui.gradient(0xFF2B2B33.toInt(), 0xFF0A0A0F.toInt(), Ui.dp(activity, 18f))
            setPadding(Ui.dp(activity, 10f), Ui.dp(activity, 10f), Ui.dp(activity, 10f), Ui.dp(activity, 10f))
        }
        val previewLabel = Ui.caption(activity, "PREVIEW · bright scene / dark scene blend", Ui.TEXT_FAINT)
        previewCard.addView(previewLabel)
        previewCard.addView(Ui.spacer(activity, 6f))
        val canvas = SubtitleCanvas(activity)
        canvas.applyStyle(Prefs.style)
        canvas.setCue(
            SubtitleCue(
                0, 4000,
                "We are not going back. Not this time.",
                translation = if (Prefs.targetLang.isBlank()) null else
                    "No vamos a volver. Esta vez no.",
                lang = Prefs.sourceLang
            )
        )
        previewCard.addView(canvas, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
        page.addView(previewCard)
        page.addView(Ui.spacer(activity, 12f))

        fun rerender() {
            canvas.applyStyle(Prefs.style)
            canvas.requestLayout()
            canvas.invalidate()
        }

        // --------------------------------------------------------------- layout
        val displayCard = Ui.card(activity)
        displayCard.addView(Parts.cardTitle(activity, "Display"))
        displayCard.addView(
            Ui.caption(activity, "Subtitle mode")
        )
        displayCard.addView(Ui.segmented(
            activity, listOf("Original", "Translated", "Both"),
            when (Prefs.style.mode) {
                SubtitleMode.ORIGINAL -> 0
                SubtitleMode.TRANSLATED -> 1
                SubtitleMode.BOTH -> 2
            }
        ) { index ->
            Prefs.style = Prefs.style.copy(
                mode = when (index) {
                    0 -> SubtitleMode.ORIGINAL
                    1 -> SubtitleMode.TRANSLATED
                    else -> SubtitleMode.BOTH
                }
            )
            canvas.applyStyle(Prefs.style)
            canvas.invalidate()
        })
        displayCard.addView(Ui.spacer(activity, 10f))
        displayCard.addView(Ui.caption(activity, "Alignment"))
        displayCard.addView(Ui.segmented(activity, listOf("Left", "Centre", "Right"), Prefs.style.textAlign) { index ->
            Prefs.style = Prefs.style.copy(textAlign = index)
            canvas.applyStyle(Prefs.style)
            canvas.invalidate()
        })
        displayCard.addView(Ui.spacer(activity, 10f))
        displayCard.addView(Ui.caption(activity, "Position"))
        displayCard.addView(Ui.segmented(
            activity, listOf("Top", "Middle", "Bottom"),
            when (Prefs.style.anchor) {
                SubtitleAnchor.TOP -> 0
                SubtitleAnchor.MIDDLE -> 1
                SubtitleAnchor.BOTTOM -> 2
            }
        ) { index ->
            Prefs.style = Prefs.style.copy(
                anchor = when (index) {
                    0 -> SubtitleAnchor.TOP
                    1 -> SubtitleAnchor.MIDDLE
                    else -> SubtitleAnchor.BOTTOM
                }
            )
        })
        displayCard.addView(Ui.spacer(activity, 8f))
        displayCard.addView(Ui.caption(activity, "Distance from edge: ${(Prefs.style.offsetPercent * 100).toInt()}%"))
        displayCard.addView(Ui.slider(activity, Prefs.style.offsetPercent, 0.02f, 0.45f) {
            Prefs.style = Prefs.style.copy(offsetPercent = it)
        })
        displayCard.addView(Ui.caption(activity, "Maximum lines: ${Prefs.style.maxLines}"))
        displayCard.addView(Ui.slider(activity, Prefs.style.maxLines.toFloat(), 1f, 6f) {
            val lines = it.toInt().coerceIn(1, 6)
            if (lines != Prefs.style.maxLines) {
                Prefs.style = Prefs.style.copy(maxLines = lines)
                canvas.applyStyle(Prefs.style)
                canvas.invalidate()
            }
        })
        page.addView(displayCard)
        page.addView(Ui.spacer(activity, 12f))

        // ----------------------------------------------------------------- type
        val typeCard = Ui.card(activity)
        typeCard.addView(Parts.cardTitle(activity, "Type"))
        typeCard.addView(Ui.caption(activity, "Font family"))
        val fontFlow = Ui.FlowLayout(activity)
        fonts.forEach { (family, label) ->
            fontFlow.addView(Ui.chip(activity, label, Prefs.style.fontFamily == family, Ui.PURPLE) {
                Prefs.style = Prefs.style.copy(fontFamily = family)
                canvas.applyStyle(Prefs.style)
                canvas.invalidate()
                activity.refresh()
            })
        }
        typeCard.addView(fontFlow)
        typeCard.addView(Ui.spacer(activity, 10f))
        typeCard.addView(Ui.caption(activity, "Size: ${Prefs.style.fontSizeSp.toInt()} sp"))
        typeCard.addView(Ui.slider(activity, Prefs.style.fontSizeSp, 12f, 34f) {
            Prefs.style = Prefs.style.copy(fontSizeSp = Math.round(it).toFloat())
            canvas.applyStyle(Prefs.style)
            canvas.invalidate()
        })
        typeCard.addView(Ui.spacer(activity, 6f))
        typeCard.addView(Ui.caption(activity, "Text colour"))
        val colorFlow = Ui.FlowLayout(activity)
        textColors.forEach { color ->
            colorFlow.addView(swatch(activity, color, Prefs.style.textColor == color) {
                Prefs.style = Prefs.style.copy(textColor = color)
                canvas.applyStyle(Prefs.style)
                canvas.invalidate()
                activity.refresh()
            })
        }
        typeCard.addView(colorFlow)
        typeCard.addView(Ui.spacer(activity, 8f))
        typeCard.addView(Ui.caption(activity, "Translation colour"))
        val transFlow = Ui.FlowLayout(activity)
        textColors.forEach { color ->
            transFlow.addView(swatch(activity, color, Prefs.style.translationColor == color) {
                Prefs.style = Prefs.style.copy(translationColor = color)
                canvas.applyStyle(Prefs.style)
                canvas.invalidate()
                activity.refresh()
            })
        }
        typeCard.addView(transFlow)
        page.addView(typeCard)
        page.addView(Ui.spacer(activity, 12f))

        // ----------------------------------------------------------- background
        val bgCard = Ui.card(activity)
        bgCard.addView(Parts.cardTitle(activity, "Background & depth"))
        bgCard.addView(Ui.caption(activity, "Background colour"))
        val bgFlow = Ui.FlowLayout(activity)
        bgColors.forEach { color ->
            bgFlow.addView(swatch(activity, color, Prefs.style.backgroundColor == color) {
                Prefs.style = Prefs.style.copy(backgroundColor = color)
                canvas.applyStyle(Prefs.style)
                canvas.invalidate()
                activity.refresh()
            })
        }
        bgCard.addView(bgFlow)
        bgCard.addView(Ui.spacer(activity, 8f))
        bgCard.addView(Ui.caption(activity, "Background transparency: ${100 - Prefs.style.backgroundAlpha * 100 / 255}%"))
        bgCard.addView(Ui.slider(activity, Prefs.style.backgroundAlpha.toFloat(), 0f, 255f) {
            Prefs.style = Prefs.style.copy(backgroundAlpha = it.toInt())
            canvas.applyStyle(Prefs.style)
            canvas.invalidate()
        })
        bgCard.addView(Ui.spacer(activity, 8f))
        bgCard.addView(Ui.caption(activity, "Corner radius: ${Prefs.style.cornerRadiusDp.toInt()} dp"))
        bgCard.addView(Ui.slider(activity, Prefs.style.cornerRadiusDp, 0f, 30f) {
            Prefs.style = Prefs.style.copy(cornerRadiusDp = it)
            canvas.applyStyle(Prefs.style)
            canvas.invalidate()
        })
        bgCard.addView(Ui.divider(activity, 0x14))
        bgCard.addView(Ui.switchRow(activity, "Text outline", "Keeps text readable over bright scenes", Prefs.style.outlineEnabled) {
            Prefs.style = Prefs.style.copy(outlineEnabled = it)
            canvas.applyStyle(Prefs.style)
            canvas.invalidate()
        })
        bgCard.addView(Ui.caption(activity, "Outline width: ${"%.1f".format(Prefs.style.outlineWidth)} dp"))
        bgCard.addView(Ui.slider(activity, Prefs.style.outlineWidth, 0.5f, 6f) {
            Prefs.style = Prefs.style.copy(outlineWidth = it)
            canvas.applyStyle(Prefs.style)
            canvas.invalidate()
        })
        bgCard.addView(Ui.switchRow(activity, "Drop shadow", "Adds cinematic depth", Prefs.style.shadowEnabled) {
            Prefs.style = Prefs.style.copy(shadowEnabled = it)
            canvas.applyStyle(Prefs.style)
            canvas.invalidate()
        })
        bgCard.addView(Ui.switchRow(activity, "Uppercase translation", "Common for dubbed-style captions", Prefs.style.uppercaseTranslation) {
            Prefs.style = Prefs.style.copy(uppercaseTranslation = it)
            canvas.applyStyle(Prefs.style)
            canvas.invalidate()
        })
        page.addView(bgCard)
        page.addView(Ui.spacer(activity, 12f))

        val syncCard = Ui.card(activity)
        syncCard.addView(Parts.cardTitle(activity, "Synchronisation"))
        val syncRow = LinearLayout(activity).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        val syncValue = Ui.text(activity, "%.1f s".format(Prefs.delayMs / 1000.0), 14f, Ui.BLUE, Ui.FONT_MONO)
        syncRow.addView(syncValue, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        syncRow.addView(Ui.chip(activity, "−0.5s") {
            Prefs.delayMs = (Prefs.delayMs - 500).coerceIn(-10_000, 10_000)
            syncValue.text = "%.1f s".format(Prefs.delayMs / 1000.0)
        })
        syncRow.addView(Ui.horizontalSpacer(activity, 6f))
        syncRow.addView(Ui.chip(activity, "+0.5s") {
            Prefs.delayMs = (Prefs.delayMs + 500).coerceIn(-10_000, 10_000)
            syncValue.text = "%.1f s".format(Prefs.delayMs / 1000.0)
        })
        syncCard.addView(syncRow)
        syncCard.addView(Ui.caption(activity, "Positive values delay captions; negative values bring them forward."))
        page.addView(syncCard)
        return Parts.wrap(activity, page)
    }

    private fun swatch(activity: MainActivity, color: Int, selected: Boolean, onPick: () -> Unit): View {
        val view = View(activity).apply {
            background = Ui.ring(color, Ui.dp(activity, 14f), if (selected) Ui.BLUE else 0x33FFFFFF, Ui.dp(activity, if (selected) 3f else 1f))
            isClickable = true
            setOnClickListener { onPick() }
            layoutParams = LinearLayout.LayoutParams(Ui.dp(activity, 34f), Ui.dp(activity, 34f))
        }
        return view
    }
}
