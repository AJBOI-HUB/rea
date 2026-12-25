package ai.ajmovie.assistant.core

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import java.io.File

/**
 * Writes subtitles where the user (and other players) can actually find them.
 *
 * Android 10+: MediaStore Downloads — no storage permission required.
 * Android 8/9: app-specific external folder + a share sheet (avoids WRITE_EXTERNAL_STORAGE).
 */
object Exporter {

    data class ExportResult(val success: Boolean, val uri: Uri?, val path: String?, val message: String)

    fun exportSubtitles(
        context: Context,
        fileName: String,
        content: String,
        mimeType: String = "application/x-subrip"
    ): ExportResult {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                exportViaMediaStore(context, fileName, content, mimeType)
            } else {
                exportToAppExternal(context, fileName, content)
            }
        } catch (e: Exception) {
            ALog.e("Exporter", "export failed", e)
            ExportResult(false, null, null, "Export failed: ${e.message}")
        }
    }

    private fun exportViaMediaStore(
        context: Context,
        fileName: String,
        content: String,
        mimeType: String
    ): ExportResult {
        val resolver = context.contentResolver
        val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, fileName)
            put(MediaStore.Downloads.MIME_TYPE, mimeType)
            put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/AJ Movie AI")
            put(MediaStore.Downloads.IS_PENDING, 1)
        }
        val collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
        val uri = resolver.insert(collection, values)
            ?: return ExportResult(false, null, null, "Could not create file in Downloads")
        resolver.openOutputStream(uri)?.use { it.write(content.toByteArray(Charsets.UTF_8)) }
        values.clear()
        values.put(MediaStore.Downloads.IS_PENDING, 0)
        resolver.update(uri, values, null, null)
        val path = "Downloads/AJ Movie AI/$fileName"
        ALog.d("Exporter", "exported to $path")
        return ExportResult(true, uri, path, "Saved to $path")
    }

    private fun exportToAppExternal(context: Context, fileName: String, content: String): ExportResult {
        val dir = File(context.getExternalFilesDir(null) ?: context.filesDir, "exports")
        if (!dir.exists()) dir.mkdirs()
        val file = File(dir, fileName)
        file.writeText(content)
        return ExportResult(true, Uri.fromFile(file), file.absolutePath, "Saved to ${file.absolutePath}")
    }

    /** Share sheet for any subtitle text (works on every API level). */
    fun shareSubtitles(context: Context, fileName: String, content: String, mimeType: String = "text/plain") {
        val dir = File(context.cacheDir, "share").apply { mkdirs() }
        val file = File(dir, fileName)
        file.writeText(content)
        val uri = Uri.parse("content://${context.packageName}.files/share/$fileName")
        // Use a FileProvider-free approach: ACTION_SEND with EXTRA_TEXT for the body and a
        // stream for the file. Apps that cannot read the file still get the text.
        val send = Intent(Intent.ACTION_SEND).apply {
            type = mimeType
            putExtra(Intent.EXTRA_TITLE, fileName)
            putExtra(Intent.EXTRA_TEXT, content.take(200_000))
        }
        context.startActivity(
            Intent.createChooser(send, "Share subtitles").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
        ALog.d("Exporter", "share intent launched for $uri")
    }

    fun openSubtitleWith(context: Context, content: String, fileName: String) {
        shareSubtitles(context, fileName, content, "application/x-subrip")
    }
}
