package com.ajstudio.core

import android.content.Context
import android.media.MediaMetadataRetriever
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.security.MessageDigest
import java.util.UUID

/** Copies a song the listener picked into the app's folder, so it plays offline for good. */
internal object MusicImporter {
  private const val SPACE_MARGIN = 32L * 1024 * 1024
  private const val MAX_ARTWORK_BYTES = 6 * 1024 * 1024
  private val EXTENSION = Regex("^[a-z0-9]{2,5}$")

  /** Returns what was saved, or an errorCode of unreadable, unsupported or no_space. */
  fun add(context: Context, displayName: String, open: () -> InputStream?): Map<String, Any?> {
    val folder = MusicFiles.directory(context)
    val part = File(folder, "import-${UUID.randomUUID()}.part")
    try {
      val md5 = open()?.use { copy(it, part, folder) } ?: return failure("unreadable")
      val duration = MusicFiles.probeAudio(part) ?: return failure("unsupported")
      val extension = displayName.substringAfterLast('.', "").lowercase().takeIf(EXTENSION::matches) ?: "mp3"
      // Named by content, so adding the same song again reuses the one copy.
      val target = MusicFiles.resolve(context, "phone-$md5.$extension")
      if (!target.isFile && !part.renameTo(target)) return failure("unreadable")
      return mapOf(
        "fileName" to target.name,
        "md5" to md5,
        "bytes" to target.length().toDouble(),
        "durationMs" to duration.toDouble(),
      ) + readTags(context, target)
    } catch (_: OutOfSpace) {
      return failure("no_space")
    } catch (error: IOException) {
      return failure(if (error.message.orEmpty().contains("ENOSPC")) "no_space" else "unreadable")
    } catch (_: SecurityException) {
      return failure("unreadable")
    } finally {
      part.delete()
    }
  }

  private class OutOfSpace : IOException()

  private fun failure(code: String) = mapOf<String, Any?>("errorCode" to code)

  private fun copy(input: InputStream, part: File, folder: File): String {
    val digest = MessageDigest.getInstance("MD5")
    part.outputStream().use { output ->
      val buffer = ByteArray(256 * 1024)
      while (true) {
        val read = input.read(buffer)
        if (read < 0) break
        if (folder.usableSpace < SPACE_MARGIN) throw OutOfSpace()
        digest.update(buffer, 0, read)
        output.write(buffer, 0, read)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  /** Tags are optional: a file without them still imports. */
  private fun readTags(context: Context, file: File): Map<String, Any?> {
    val retriever = MediaMetadataRetriever()
    return try {
      retriever.setDataSource(file.path)
      mapOf(
        "title" to retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE),
        "artist" to retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST),
        "album" to retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUM),
        "genre" to retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_GENRE),
        "year" to retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_YEAR),
        "artworkFile" to saveArtwork(context, file, retriever.embeddedPicture),
      )
    } catch (_: Exception) {
      emptyMap()
    } finally {
      runCatching { retriever.release() }
    }
  }

  private fun saveArtwork(context: Context, file: File, picture: ByteArray?): String? {
    if (picture == null || picture.isEmpty() || picture.size > MAX_ARTWORK_BYTES) return null
    val artwork = MusicFiles.resolve(context, "${file.name}.art")
    return try {
      artwork.writeBytes(picture)
      artwork.name
    } catch (_: IOException) {
      artwork.delete()
      null
    }
  }
}
