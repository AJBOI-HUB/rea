package ai.ajmovie.assistant.ui.screens

import ai.ajmovie.assistant.ai.TranslationService
import ai.ajmovie.assistant.app.SessionController
import ai.ajmovie.assistant.core.Exporter
import ai.ajmovie.assistant.core.LanguageCatalog
import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.core.SecureStore
import ai.ajmovie.assistant.core.SubtitleFormats
import ai.ajmovie.assistant.core.SubtitleLibraryStore
import ai.ajmovie.assistant.ui.MainActivity
import ai.ajmovie.assistant.ui.Parts
import ai.ajmovie.assistant.ui.Ui
import ai.ajmovie.assistant.ui.WordLookup
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

/** The full live transcript of the current (or last) caption session. */
object TranscriptScreen {

    private val io = Executors.newSingleThreadExecutor { r -> Thread(r, "aj-transcript").apply { isDaemon = true } }

    fun build(activity: MainActivity): View {
        val page = Parts.page(activity)
        val cues = SessionController.sessionTranscript()
        val status = SessionController.currentStatus
        page.addView(
            Parts.appBar(
                activity, "Transcript",
                if (cues.isEmpty()) "No captions captured yet"
                else "${cues.size} lines · ${if (status.running) "live" else "session ended"}",
                onBack = { activity.goBack() },
                trailing = Ui.ghostButton(activity, "Save", Ui.GREEN) { save(activity, cues) }
            )
        )
        page.addView(Ui.spacer(activity, 12f))

        if (cues.isEmpty()) {
            val card = Ui.card(activity)
            card.addView(
                Parts.emptyState(
                    activity, "≡", "Nothing transcribed yet",
                    "Start captions from the floating panel while a film plays. Every recognised line appears here with its timestamp, and any word can be tapped for a definition."
                )
            )
            page.addView(card)
            return Parts.wrap(activity, page)
        }

        val actions = LinearLayout(activity).apply { orientation = LinearLayout.HORIZONTAL }
        actions.addView(Ui.ghostButton(activity, "Export SRT", Ui.GREEN) { export(activity, cues, vtt = false) })
        actions.addView(Ui.horizontalSpacer(activity, 8f))
        actions.addView(Ui.ghostButton(activity, "Export VTT", Ui.GREEN) { export(activity, cues, vtt = true) })
        actions.addView(Ui.horizontalSpacer(activity, 8f))
        actions.addView(Ui.ghostButton(activity, "Translate all", Ui.PURPLE) { translateAll(activity, cues) })
        page.addView(actions)
        page.addView(Ui.spacer(activity, 12f))

        val listCard = Ui.card(activity, radiusDp = 16f)
        listCard.setPadding(Ui.dp(activity, 12f), Ui.dp(activity, 10f), Ui.dp(activity, 12f), Ui.dp(activity, 10f))
        cues.forEach { cue ->
            val row = LinearLayout(activity).apply {
                orientation = LinearLayout.HORIZONTAL
                setPadding(0, Ui.dp(activity, 7f), 0, Ui.dp(activity, 7f))
            }
            row.addView(
                Ui.text(activity, SubtitleFormats.fmtSrt(cue.startMs).take(8), 10f, Ui.PURPLE, Ui.FONT_MONO),
                LinearLayout.LayoutParams(Ui.dp(activity, 62f), LinearLayout.LayoutParams.WRAP_CONTENT)
            )
            val col = Ui.column(activity)
            col.addView(WordLookup.makeClickable(activity, cue.text) { word ->
                WordLookup.showDefinition(activity, word)
            })
            cue.translation?.let { trans ->
                val tv = WordLookup.makeClickable(activity, trans) { word ->
                    WordLookup.showDefinition(activity, word)
                }
                tv.setTextColor(Ui.BLUE)
                col.addView(tv)
            }
            row.addView(col, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
            listCard.addView(row)
        }
        page.addView(listCard)
        page.addView(Ui.spacer(activity, 12f))
        val meta = Ui.card(activity, color = 0xFF15121C.toInt())
        meta.addView(
            Parts.keyValue(
                activity, "Session started",
                SimpleDateFormat("d MMM, HH:mm", Locale.getDefault()).format(Date(SessionController.sessionStartEpochMs))
            )
        )
        meta.addView(Parts.keyValue(activity, "Audio source", status.audioSource.name.lowercase().replaceFirstChar { it.uppercase() }))
        meta.addView(Parts.keyValue(activity, "Engine", status.engineMode.name.lowercase().replaceFirstChar { it.uppercase() }))
        meta.addView(Parts.keyValue(activity, "Detected language", LanguageCatalog.label(status.detectedLanguage ?: Prefs.sourceLang)))
        meta.addView(Ui.spacer(activity, 8f))
        meta.addView(Ui.ghostButton(activity, "Clear transcript", Ui.RED) {
            SessionController.clearTranscript()
            activity.refresh()
        })
        page.addView(meta)
        return Parts.wrap(activity, page)
    }

    private fun save(activity: MainActivity, cues: List<ai.ajmovie.assistant.core.SubtitleCue>) {
        if (cues.isEmpty()) return
        val entry = SubtitleLibraryStore.save(
            activity, "Live session", cues, Prefs.sourceLang,
            Prefs.targetLang.ifBlank { null }, "srt"
        )
        Ui.toast(activity, "Saved ${entry.cueCount} lines to the library")
    }

    private fun export(activity: MainActivity, cues: List<ai.ajmovie.assistant.core.SubtitleCue>, vtt: Boolean) {
        val stamp = SimpleDateFormat("yyyyMMdd-HHmm", Locale.US).format(Date())
        val body = if (vtt) SubtitleFormats.toVtt(cues) else SubtitleFormats.toSrt(cues)
        val result = Exporter.exportSubtitles(
            activity, "aj-transcript-$stamp.${if (vtt) "vtt" else "srt"}", body,
            if (vtt) "text/vtt" else "application/x-subrip"
        )
        Ui.toast(activity, result.message)
    }

    private fun translateAll(activity: MainActivity, cues: List<ai.ajmovie.assistant.core.SubtitleCue>) {
        val target = Prefs.targetLang
        if (target.isBlank()) {
            Ui.toast(activity, "Pick a translation language first")
            return
        }
        Ui.toast(activity, "Translating ${cues.size} lines…")
        io.execute {
            val service = TranslationService.forSelection(
                Prefs.translator, Prefs.libreUrl, SecureStore.get(activity, SecureStore.KEY_LIBRE),
                Prefs.openAiBase, SecureStore.get(activity, SecureStore.KEY_OPENAI),
                Prefs.chatModel, Prefs.myMemoryEmail
            )
            val translated = cues.map { cue ->
                val res = service.translateBlocking(cue.text, cue.lang ?: Prefs.sourceLang, target)
                cue.copy(translation = if (res.error == null) res.text else cue.translation)
            }
            service.shutdown()
            SubtitleLibraryStore.save(
                activity, "Live session · ${LanguageCatalog.label(target)}", translated,
                Prefs.sourceLang, target, "srt", translated = true
            )
            activity.runOnUiThread {
                Ui.toast(activity, "Translated transcript saved to library")
                activity.refresh()
            }
        }
    }
}
