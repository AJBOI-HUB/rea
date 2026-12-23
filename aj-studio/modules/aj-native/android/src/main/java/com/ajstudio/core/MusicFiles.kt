package com.ajstudio.core

import android.content.Context
import android.media.MediaExtractor
import android.media.MediaFormat
import java.io.File

/** Owns the app-private folder that holds downloaded audio and artwork. */
internal object MusicFiles {
  private val SAFE_NAME = Regex("^[A-Za-z0-9][A-Za-z0-9._-]{0,180}$")

  fun directory(context: Context): File =
    File(context.filesDir, "music").apply { mkdirs() }

  /** Resolves a bare file name. Anything that could leave the folder is refused. */
  fun resolve(context: Context, name: String): File {
    require(SAFE_NAME.matches(name) && !name.contains("..")) { "Invalid file name" }
    return File(directory(context), name)
  }

  fun partOf(file: File) = File(file.path + ".part")

  fun validatorOf(file: File) = File(file.path + ".etag")

  fun discardPartial(file: File) {
    partOf(file).delete()
    validatorOf(file).delete()
  }

  /**
   * Opens the file with Android's own media stack and returns its duration in
   * milliseconds, 0 when the container does not state one, or null when there
   * is no audio track Android can read.
   */
  fun probeAudio(file: File): Long? {
    if (!file.isFile || file.length() == 0L) return null
    val extractor = MediaExtractor()
    return try {
      extractor.setDataSource(file.path)
      (0 until extractor.trackCount)
        .map { extractor.getTrackFormat(it) }
        .firstOrNull { it.getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true }
        ?.let { if (it.containsKey(MediaFormat.KEY_DURATION)) it.getLong(MediaFormat.KEY_DURATION) / 1000 else 0L }
    } catch (_: Exception) {
      null
    } finally {
      extractor.release()
    }
  }
}
