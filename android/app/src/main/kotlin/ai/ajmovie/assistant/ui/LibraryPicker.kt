package ai.ajmovie.assistant.ui

import ai.ajmovie.assistant.core.LibraryEntry
import ai.ajmovie.assistant.core.SubtitleLibraryStore
import android.app.Activity
import android.app.AlertDialog

/** Reusable "pick a saved subtitle" dialog (used by the player and the library screens). */
object LibraryPicker {

    fun show(activity: Activity, onPick: (LibraryEntry) -> Unit) {
        val entries = SubtitleLibraryStore.list(activity)
        if (entries.isEmpty()) {
            AlertDialog.Builder(activity, android.R.style.Theme_Material_Dialog_Alert)
                .setTitle("Subtitle library")
                .setMessage("Nothing saved yet. Import an SRT/VTT file or save a live session first.")
                .setPositiveButton("OK", null)
                .show()
            return
        }
        val labels = entries.map { "${it.title} · ${it.cueCount} lines" }.toTypedArray()
        AlertDialog.Builder(activity, android.R.style.Theme_Material_Dialog_Alert)
            .setTitle("Choose subtitles")
            .setItems(labels) { _, which -> onPick(entries[which]) }
            .setNegativeButton("Cancel", null)
            .show()
    }
}
