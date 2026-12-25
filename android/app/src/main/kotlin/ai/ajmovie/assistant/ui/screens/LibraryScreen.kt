package ai.ajmovie.assistant.ui.screens

import ai.ajmovie.assistant.ai.TranslationService
import ai.ajmovie.assistant.core.Exporter
import ai.ajmovie.assistant.core.LanguageCatalog
import ai.ajmovie.assistant.core.LibraryEntry
import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.core.SecureStore
import ai.ajmovie.assistant.core.SubtitleCue
import ai.ajmovie.assistant.core.SubtitleFormats
import ai.ajmovie.assistant.core.SubtitleLibraryStore
import ai.ajmovie.assistant.ui.MainActivity
import ai.ajmovie.assistant.ui.Parts
import ai.ajmovie.assistant.ui.Ui
import ai.ajmovie.assistant.ui.WordLookup
import android.app.AlertDialog
import android.app.ProgressDialog
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.ScrollView
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

/** Saved subtitle library: open, translate, export, share, delete. */
object LibraryScreen {

    private val io = Executors.newSingleThreadExecutor { r -> Thread(r, "aj-library").apply { isDaemon = true } }

    fun build(activity: MainActivity): View {
        val page = Parts.page(activity)
        val entries = SubtitleLibraryStore.list(activity)
        page.addView(
            Parts.appBar(
                activity, "Subtitle library", "${entries.size} files · ${formatSize(SubtitleLibraryStore.storageSizeBytes(activity))} on device",
                onBack = { activity.goBack() },
                trailing = Ui.ghostButton(activity, "Import", Ui.GREEN) { activity.pickSubtitleFile() }
            )
        )
        page.addView(Ui.spacer(activity, 16f))

        if (entries.isEmpty()) {
            val card = Ui.card(activity)
            card.addView(
                Parts.emptyState(
                    activity, "▤", "Nothing saved yet",
                    "Live captions you save from the panel, and SRT/VTT files you import, land here. Everything stays on your device."
                )
            )
            card.addView(Ui.ghostButton(activity, "Import SRT / VTT", Ui.GREEN) { activity.pickSubtitleFile() })
            page.addView(card)
        } else {
            entries.forEach { entry ->
                page.addView(entryCard(activity, entry))
                page.addView(Ui.spacer(activity, 10f))
            }
        }
        page.addView(Ui.spacer(activity, 10f))
        val tip = Ui.card(activity, color = 0xFF15121C.toInt())
        tip.addView(Parts.cardTitle(activity, "Export targets"))
        tip.addView(Parts.bulletLine(activity, "Android 10+: files are written to Downloads/AJ Movie AI — visible to VLC, MX Player and any file manager.", Ui.TEXT_DIM))
        tip.addView(Parts.bulletLine(activity, "Android 8/9: files go to the app's external folder and can be shared with the share sheet.", Ui.TEXT_DIM))
        page.addView(tip)
        return Parts.wrap(activity, page)
    }

    private fun entryCard(activity: MainActivity, entry: LibraryEntry): View {
        val card = Ui.card(activity)
        val header = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val col = Ui.column(activity)
        col.addView(Ui.text(activity, entry.title, 15f, Ui.TEXT, Ui.FONT_MEDIUM))
        val stamp = SimpleDateFormat("d MMM yyyy, HH:mm", Locale.getDefault()).format(Date(entry.createdAt))
        col.addView(
            Ui.caption(
                activity,
                "$stamp · ${entry.cueCount} lines" +
                    (entry.sourceLang?.let { " · ${LanguageCatalog.label(it)}" } ?: "") +
                    (entry.targetLang?.let { " → ${LanguageCatalog.label(it)}" } ?: "")
            )
        )
        header.addView(col, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        header.addView(Parts.badge(activity, entry.fileName.substringAfterLast('.'), Ui.PURPLE))
        card.addView(header)
        card.addView(Ui.spacer(activity, 8f))

        val actions = LinearLayout(activity).apply { orientation = LinearLayout.HORIZONTAL }
        actions.addView(Ui.ghostButton(activity, "Open", Ui.BLUE) { openViewer(activity, entry) })
        actions.addView(Ui.horizontalSpacer(activity, 6f))
        actions.addView(Ui.ghostButton(activity, "SRT", Ui.GREEN) { export(activity, entry, vtt = false) })
        actions.addView(Ui.horizontalSpacer(activity, 6f))
        actions.addView(Ui.ghostButton(activity, "VTT", Ui.GREEN) { export(activity, entry, vtt = true) })
        card.addView(actions)
        val actions2 = LinearLayout(activity).apply { orientation = LinearLayout.HORIZONTAL }
        actions2.addView(Ui.ghostButton(activity, "Translate", Ui.PURPLE) { translateFile(activity, entry) })
        actions2.addView(Ui.horizontalSpacer(activity, 6f))
        actions2.addView(Ui.ghostButton(activity, "Share", Ui.TEXT_DIM) { share(activity, entry) })
        actions2.addView(Ui.horizontalSpacer(activity, 6f))
        actions2.addView(Ui.ghostButton(activity, "Delete", Ui.RED) {
            AlertDialog.Builder(activity, android.R.style.Theme_Material_Dialog_Alert)
                .setTitle("Delete ${entry.title}?")
                .setPositiveButton("Delete") { _, _ ->
                    SubtitleLibraryStore.delete(activity, entry)
                    activity.refresh()
                }
                .setNegativeButton("Cancel", null)
                .show()
        })
        card.addView(actions2, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
            topMargin = Ui.dp(activity, 6f)
        })
        return card
    }

    fun openViewer(activity: MainActivity, entry: LibraryEntry) {
        val cues = SubtitleLibraryStore.read(activity, entry)
        showCueViewer(activity, entry.title, cues, entry.targetLang)
    }

    fun showCueViewer(activity: MainActivity, title: String, cues: List<SubtitleCue>, targetLang: String?) {
        val container = Ui.column(activity)
        container.setPadding(Ui.dp(activity, 16f), Ui.dp(activity, 14f), Ui.dp(activity, 16f), Ui.dp(activity, 14f))
        container.addView(Ui.text(activity, title, 18f, Ui.TEXT, Ui.FONT_DISPLAY))
        container.addView(Ui.caption(activity, "${cues.size} lines · tap any word for a definition"))
        container.addView(Ui.spacer(activity, 10f))
        if (cues.isEmpty()) {
            container.addView(Ui.caption(activity, "This file has no readable cues.", Ui.AMBER))
        } else {
            cues.take(400).forEach { cue ->
                val row = LinearLayout(activity).apply {
                    orientation = LinearLayout.HORIZONTAL
                    setPadding(0, Ui.dp(activity, 6f), 0, Ui.dp(activity, 6f))
                }
                row.addView(
                    Ui.text(activity, SubtitleFormats.fmtSrt(cue.startMs).take(8), 10.5f, Ui.TEXT_FAINT, Ui.FONT_MONO),
                    LinearLayout.LayoutParams(Ui.dp(activity, 64f), LinearLayout.LayoutParams.WRAP_CONTENT)
                )
                val col = Ui.column(activity)
                col.addView(WordLookup.makeClickable(activity, cue.text) { word ->
                    WordLookup.showDefinition(activity, word)
                })
                cue.translation?.let { trans ->
                    col.addView(WordLookup.makeClickable(activity, trans) { word ->
                        WordLookup.showDefinition(activity, word)
                    }.apply { setTextColor(Ui.BLUE) })
                }
                row.addView(col, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
                container.addView(row)
            }
        }
        val scroll = ScrollView(activity).apply {
            addView(container, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
        }
        AlertDialog.Builder(activity, android.R.style.Theme_Material_Dialog_Alert)
            .setView(scroll)
            .setPositiveButton("Close", null)
            .show()
    }

    private fun export(activity: MainActivity, entry: LibraryEntry, vtt: Boolean) {
        val cues = SubtitleLibraryStore.read(activity, entry)
        if (cues.isEmpty()) {
            Ui.toast(activity, "Nothing to export")
            return
        }
        val body = if (vtt) SubtitleFormats.toVtt(cues, translated = entry.targetLang != null)
        else SubtitleFormats.toSrt(cues, translated = entry.targetLang != null)
        val name = entry.fileName.substringBeforeLast('.') + "." + if (vtt) "vtt" else "srt"
        val result = Exporter.exportSubtitles(
            activity, name, body,
            if (vtt) "text/vtt" else "application/x-subrip"
        )
        Ui.toast(activity, result.message)
    }

    private fun share(activity: MainActivity, entry: LibraryEntry) {
        val cues = SubtitleLibraryStore.read(activity, entry)
        val body = SubtitleFormats.toSrt(cues, translated = entry.targetLang != null)
        Exporter.shareSubtitles(activity, entry.fileName, body)
    }

    private fun translateFile(activity: MainActivity, entry: LibraryEntry) {
        val target = Prefs.targetLang
        if (target.isBlank()) {
            Ui.toast(activity, "Pick a translation language first (Languages)")
            return
        }
        val cues = SubtitleLibraryStore.read(activity, entry)
        if (cues.isEmpty()) return
        val progress = ProgressDialog(activity).apply {
            setMessage("Translating ${cues.size} lines to ${LanguageCatalog.label(target)}…")
            setCancelable(false)
            show()
        }
        io.execute {
            val service = TranslationService.forSelection(
                Prefs.translator, Prefs.libreUrl, SecureStore.get(activity, SecureStore.KEY_LIBRE),
                Prefs.openAiBase, SecureStore.get(activity, SecureStore.KEY_OPENAI),
                Prefs.chatModel, Prefs.myMemoryEmail
            )
            val translated = cues.map { cue ->
                val result = service.translateBlocking(cue.text, entry.sourceLang ?: Prefs.sourceLang, target)
                cue.copy(translation = if (result.error == null) result.text else cue.translation)
            }
            service.shutdown()
            val saved = SubtitleLibraryStore.save(
                activity,
                title = "${entry.title} · ${LanguageCatalog.label(target)}",
                cues = translated,
                sourceLang = entry.sourceLang,
                targetLang = target,
                format = entry.fileName.substringAfterLast('.', "srt"),
                translated = true
            )
            activity.runOnUiThread {
                runCatching { progress.dismiss() }
                Ui.toast(activity, "Saved ${saved.cueCount} translated lines")
                activity.refresh()
            }
        }
    }

    private fun formatSize(bytes: Long): String = when {
        bytes > 1_048_576 -> "%.1f MB".format(bytes / 1_048_576.0)
        bytes > 1024 -> "${bytes / 1024} KB"
        else -> "$bytes B"
    }
}
