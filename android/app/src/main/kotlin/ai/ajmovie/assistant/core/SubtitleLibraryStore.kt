package ai.ajmovie.assistant.core

import android.content.Context
import android.net.Uri
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * On-device subtitle library: saved sessions, imported SRT/VTT files, translations.
 * Everything lives in app-private storage (no permission needed) and can be exported on
 * demand via [Exporter].
 */
object SubtitleLibraryStore {

    private const val INDEX = "library_index.json"

    private fun dir(context: Context): File =
        File(context.filesDir, "subtitles").apply { if (!exists()) mkdirs() }

    private fun indexFile(context: Context) = File(dir(context), INDEX)

    fun list(context: Context): List<LibraryEntry> {
        val f = indexFile(context)
        if (!f.exists()) return emptyList()
        return runCatching {
            val arr = JSONArray(f.readText())
            (0 until arr.length()).map { i ->
                val o = arr.getJSONObject(i)
                LibraryEntry(
                    id = o.getString("id"),
                    fileName = o.getString("file"),
                    title = o.optString("title", "Subtitles"),
                    createdAt = o.optLong("createdAt", 0L),
                    cueCount = o.optInt("cues", 0),
                    sourceLang = o.optString("src").ifBlank { null },
                    targetLang = o.optString("dst").ifBlank { null }
                )
            }.sortedByDescending { it.createdAt }
        }.getOrDefault(emptyList())
    }

    fun save(
        context: Context,
        title: String,
        cues: List<SubtitleCue>,
        sourceLang: String?,
        targetLang: String?,
        format: String = "srt",
        translated: Boolean = false
    ): LibraryEntry {
        val id = "aj_" + System.currentTimeMillis()
        val safeTitle = title.replace(Regex("[^A-Za-z0-9 _-]"), "").trim().ifBlank { "subtitles" }
            .replace(" ", "_").take(40)
        val fileName = "$id-$safeTitle.${format.lowercase()}"
        val body = if (format.equals("vtt", true)) SubtitleFormats.toVtt(cues, translated)
        else SubtitleFormats.toSrt(cues, translated)
        File(dir(context), fileName).writeText(body)
        val entry = LibraryEntry(
            id = id,
            fileName = fileName,
            title = title,
            createdAt = System.currentTimeMillis(),
            cueCount = cues.size,
            sourceLang = sourceLang,
            targetLang = targetLang
        )
        val current = list(context).toMutableList()
        current.add(0, entry)
        writeIndex(context, current)
        return entry
    }

    fun read(context: Context, entry: LibraryEntry): List<SubtitleCue> {
        val f = File(dir(context), entry.fileName)
        if (!f.exists()) return emptyList()
        return SubtitleFormats.parse(f.readText(), entry.fileName).cues
    }

    fun readFile(context: Context, file: File): List<SubtitleCue> =
        if (file.exists()) SubtitleFormats.parse(file.readText(), file.name).cues else emptyList()

    fun delete(context: Context, entry: LibraryEntry) {
        File(dir(context), entry.fileName).delete()
        writeIndex(context, list(context).filterNot { it.id == entry.id })
    }

    fun rename(context: Context, entry: LibraryEntry, newTitle: String) {
        writeIndex(
            context,
            list(context).map { if (it.id == entry.id) it.copy(title = newTitle) else it }
        )
    }

    /** Import an external SRT/VTT through the Storage Access Framework. */
    fun importUri(context: Context, uri: Uri): SubtitleTrack? {
        val text = context.contentResolver.openInputStream(uri)?.use {
            it.readBytes().toString(Charsets.UTF_8)
        } ?: return null
        val name = queryDisplayName(context, uri) ?: "imported.${if (text.trimStart().startsWith("WEBVTT")) "vtt" else "srt"}"
        val parsed = SubtitleFormats.parse(text, name)
        if (parsed.cues.isEmpty()) return null
        val entry = save(
            context,
            title = name.substringBeforeLast('.'),
            cues = parsed.cues,
            sourceLang = null,
            targetLang = null,
            format = if (name.endsWith(".vtt", true)) "vtt" else "srt"
        )
        return SubtitleTrack(entry.id, entry.title, parsed.cues, entry.createdAt, "imported")
    }

    fun queryDisplayName(context: Context, uri: Uri): String? {
        return runCatching {
            context.contentResolver.query(uri, null, null, null, null)?.use { c ->
                val idx = c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME)
                if (idx >= 0 && c.moveToFirst()) c.getString(idx) else null
            }
        }.getOrNull()
    }

    private fun writeIndex(context: Context, entries: List<LibraryEntry>) {
        val arr = JSONArray()
        entries.forEach {
            arr.put(
                JSONObject()
                    .put("id", it.id)
                    .put("file", it.fileName)
                    .put("title", it.title)
                    .put("createdAt", it.createdAt)
                    .put("cues", it.cueCount)
                    .put("src", it.sourceLang ?: "")
                    .put("dst", it.targetLang ?: "")
            )
        }
        indexFile(context).writeText(arr.toString())
    }

    fun storageSizeBytes(context: Context): Long =
        dir(context).listFiles()?.sumOf { it.length() } ?: 0L
}
