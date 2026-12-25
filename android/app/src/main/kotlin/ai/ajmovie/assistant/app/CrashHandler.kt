package ai.ajmovie.assistant.app

import ai.ajmovie.assistant.core.ALog
import android.content.Context
import java.io.File
import java.io.PrintWriter
import java.io.StringWriter
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Last-resort crash capture. Writes a readable report to filesDir/crashes so the user can
 * share it from Settings → Diagnostics, then hands over to the platform handler so the
 * process still dies cleanly (no silent zombie state).
 */
class CrashHandler(
    private val context: Context,
    private val previous: Thread.UncaughtExceptionHandler?
) : Thread.UncaughtExceptionHandler {

    override fun uncaughtException(thread: Thread, throwable: Throwable) {
        runCatching {
            val dir = File(context.filesDir, "crashes").apply { mkdirs() }
            val stamp = SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(Date())
            val file = File(dir, "crash-$stamp.txt")
            val sw = StringWriter()
            PrintWriter(sw).use { pw ->
                pw.println("AJ Movie AI crash report")
                pw.println("time: ${Date()}")
                pw.println("thread: ${thread.name}")
                pw.println("running=${SessionController.isRunning}")
                pw.println("status=${SessionController.statusSnapshot()}")
                pw.println()
                throwable.printStackTrace(pw)
            }
            file.writeText(sw.toString())
            ALog.e("CrashHandler", "crash written to ${file.absolutePath}", throwable)
            pruneOldCrashes(dir)
        }
        previous?.uncaughtException(thread, throwable)
    }

    private fun pruneOldCrashes(dir: File) {
        val files = dir.listFiles()?.sortedByDescending { it.lastModified() } ?: return
        files.drop(10).forEach { it.delete() }
    }

    companion object {
        fun install(context: Context) {
            val previous = Thread.getDefaultUncaughtExceptionHandler()
            Thread.setDefaultUncaughtExceptionHandler(CrashHandler(context.applicationContext, previous))
        }

        fun crashes(context: Context): List<File> =
            File(context.filesDir, "crashes").listFiles()?.sortedByDescending { it.lastModified() }
                ?: emptyList()
    }
}
