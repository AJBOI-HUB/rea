package ai.ajmovie.assistant.ui.screens

import ai.ajmovie.assistant.app.SessionController
import ai.ajmovie.assistant.core.EngineMode
import ai.ajmovie.assistant.core.LanguageCatalog
import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.ui.MainActivity
import ai.ajmovie.assistant.ui.Parts
import ai.ajmovie.assistant.ui.Ui
import android.view.View
import android.widget.LinearLayout

/** Source / target language, auto-detection and reusable presets. */
object LanguagesScreen {

    fun build(activity: MainActivity): View {
        val page = Parts.page(activity)
        page.addView(
            Parts.appBar(
                activity, "Languages",
                "Spoken language, translation target and presets",
                onBack = { activity.goBack() },
                trailing = Ui.ghostButton(activity, "Models", Ui.BLUE) { activity.navigate("models") }
            )
        )
        page.addView(Ui.spacer(activity, 16f))

        val sourceCard = Ui.card(activity)
        sourceCard.addView(Parts.cardTitle(activity, "Spoken language"))
        sourceCard.addView(Ui.switchRow(
            activity, "Auto-detect", "Detects the language from recognised speech (script + stop-word analysis)",
            Prefs.autoDetect
        ) { enabled ->
            Prefs.autoDetect = enabled
            if (SessionController.isRunning) SessionController.restartWithCurrentSettings(activity, null)
            activity.refresh()
        })
        sourceCard.addView(Ui.divider(activity, 0x14))
        sourceCard.addView(
            Ui.caption(
                activity,
                if (Prefs.autoDetect)
                    "Current guess: ${LanguageCatalog.display(Prefs.sourceLang)}"
                else "Fixed to ${LanguageCatalog.display(Prefs.sourceLang)}"
            )
        )
        sourceCard.addView(Ui.spacer(activity, 8f))
        val sourceFlow = Ui.FlowLayout(activity).apply { horizontalGap = Ui.dp(activity, 8f) }
        listOf("en-US", "fr-FR", "es-ES", "pt-BR", "ar-SA", "de-DE", "hi-IN", "zh-CN", "ja-JP", "ko-KR", "yo-NG", "ha-NG", "ig-NG", "sw-KE")
            .forEach { code ->
                sourceFlow.addView(
                    Ui.chip(activity, LanguageCatalog.label(code), Prefs.sourceLang == code && !Prefs.autoDetect, Ui.PURPLE) {
                        Prefs.sourceLang = code
                        Prefs.autoDetect = false
                        if (SessionController.isRunning) SessionController.restartWithCurrentSettings(activity, null)
                        activity.refresh()
                    }
                )
            }
        sourceCard.addView(sourceFlow)
        sourceCard.addView(Ui.spacer(activity, 8f))
        sourceCard.addView(Ui.ghostButton(activity, "All ${LanguageCatalog.all.size} languages", Ui.BLUE) {
            showFullPicker(activity, target = false)
        })
        page.addView(sourceCard)
        page.addView(Ui.spacer(activity, 12f))

        val targetCard = Ui.card(activity)
        targetCard.addView(Parts.cardTitle(activity, "Translate to"))
        targetCard.addView(
            Ui.caption(
                activity,
                when (Prefs.translator) {
                    "libretranslate" -> "Provider: LibreTranslate (${Prefs.libreUrl})"
                    "openai" -> "Provider: ${Prefs.chatModel} via ${Prefs.openAiBase}"
                    "offline" -> "Provider: bundled offline glossary (limited)"
                    else -> "Provider: MyMemory (free, no account)"
                }
            )
        )
        targetCard.addView(Ui.spacer(activity, 8f))
        val targetFlow = Ui.FlowLayout(activity).apply { horizontalGap = Ui.dp(activity, 8f) }
        targetFlow.addView(Ui.chip(activity, "Off", Prefs.targetLang.isBlank(), Ui.RED) {
            Prefs.targetLang = ""
            activity.refresh()
        })
        listOf("ar-SA", "fr-FR", "es-ES", "pt-BR", "de-DE", "hi-IN", "zh-CN", "ja-JP", "ko-KR", "yo-NG", "ha-NG", "ig-NG", "sw-KE", "ru-RU", "tr-TR", "id-ID")
            .forEach { code ->
                targetFlow.addView(
                    Ui.chip(activity, LanguageCatalog.label(code), Prefs.targetLang == code, Ui.BLUE) {
                        Prefs.targetLang = code
                        activity.refresh()
                    }
                )
            }
        targetCard.addView(targetFlow)
        targetCard.addView(Ui.spacer(activity, 8f))
        targetCard.addView(Ui.ghostButton(activity, "All translation targets (${LanguageCatalog.translationTargets().size})", Ui.BLUE) {
            showFullPicker(activity, target = true)
        })
        page.addView(targetCard)
        page.addView(Ui.spacer(activity, 12f))

        val presets = Ui.card(activity)
        presets.addView(Parts.cardTitle(activity, "Presets", Ui.ghostButton(activity, "Save current", Ui.GREEN) {
            val list = Prefs.presets().toMutableList()
            list.add(
                0,
                Triple(
                    "${LanguageCatalog.label(Prefs.sourceLang)} → ${LanguageCatalog.label(Prefs.targetLang)}",
                    Prefs.sourceLang, Prefs.targetLang
                )
            )
            Prefs.savePresets(list.take(8))
            Ui.toast(activity, "Preset saved")
            activity.refresh()
        }))
        val current = Prefs.presets()
        if (current.isEmpty()) {
            presets.addView(Parts.emptyState(activity, "★", "No presets", "Save a source/target pair for one-tap switching."))
        } else {
            current.forEach { (label, src, dst) ->
                val row = LinearLayout(activity).apply {
                    orientation = LinearLayout.HORIZONTAL
                    android.view.Gravity.CENTER_VERTICAL.let { gravity = it }
                    setPadding(0, Ui.dp(activity, 9f), 0, Ui.dp(activity, 9f))
                }
                row.addView(Ui.text(activity, label, 13.5f, Ui.TEXT, Ui.FONT_MEDIUM), LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
                row.addView(Parts.badge(activity, "${LanguageCatalog.toIso(src)}→${LanguageCatalog.toIso(dst)}", Ui.PURPLE))
                row.isClickable = true
                row.setOnClickListener {
                    Prefs.sourceLang = src.ifBlank { "en-US" }
                    Prefs.targetLang = dst
                    Prefs.autoDetect = false
                    if (SessionController.isRunning) SessionController.restartWithCurrentSettings(activity, null)
                    activity.refresh()
                }
                presets.addView(row)
            }
        }
        page.addView(presets)
        page.addView(Ui.spacer(activity, 12f))

        val note = Ui.card(activity, color = 0xFF15121C.toInt())
        note.addView(Parts.cardTitle(activity, "What is actually supported"))
        note.addView(
            Parts.bulletLine(
                activity,
                "Recognition: whatever your installed speech engine supports. ${LanguageCatalog.deviceSttLanguages().size} of the " +
                    "${LanguageCatalog.all.size} listed languages are common on Google-certified devices — the Language models screen checks your device.",
                Ui.TEXT_DIM
            )
        )
        note.addView(
            Parts.bulletLine(
                activity,
                "Cloud recognition (Whisper-compatible) covers 99 languages and auto-detects the spoken language.",
                Ui.TEXT_DIM
            )
        )
        note.addView(
            Parts.bulletLine(
                activity,
                "Translation: ${LanguageCatalog.translationTargets().size} targets through MyMemory/LibreTranslate; OpenAI-compatible chat providers cover whatever their model covers.",
                Ui.TEXT_DIM
            )
        )
        if (Prefs.engineMode == EngineMode.DEVICE) {
            note.addView(
                Parts.bulletLine(
                    activity,
                    "On-device mode never sends audio anywhere. Cloud mode uploads ${Prefs.sttSegmentMs / 1000.0}s audio segments to your endpoint.",
                    Ui.GREEN
                )
            )
        }
        page.addView(note)
        return Parts.wrap(activity, page)
    }

    private fun showFullPicker(activity: MainActivity, target: Boolean) {
        val list = if (target) LanguageCatalog.translationTargets() else LanguageCatalog.all
        val names = list.sortedBy { it.englishName }.map { "${it.englishName} · ${it.nativeName}" }.toTypedArray()
        android.app.AlertDialog.Builder(activity, android.R.style.Theme_Material_Dialog_Alert)
            .setTitle(if (target) "Translate to" else "Spoken language")
            .setItems(names) { _, which ->
                val lang = list.sortedBy { it.englishName }[which]
                if (target) {
                    Prefs.targetLang = lang.code
                } else {
                    Prefs.sourceLang = lang.code
                    Prefs.autoDetect = false
                    if (SessionController.isRunning) SessionController.restartWithCurrentSettings(activity, null)
                }
                activity.refresh()
            }
            .show()
    }
}
