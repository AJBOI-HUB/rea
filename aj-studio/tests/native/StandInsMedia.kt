@file:Suppress("PackageDirectoryMismatch", "UNUSED_PARAMETER")

package android.media

import java.io.File
import java.io.IOException

class MediaFormat {
  fun getString(key: String): String? = "audio/mpeg"
  fun containsKey(key: String) = true
  fun getLong(key: String) = 60_000_000L

  companion object {
    const val KEY_MIME = "mime"
    const val KEY_DURATION = "durationUs"
  }
}

class MediaExtractor {
  val trackCount = 1

  fun setDataSource(path: String) {
    val head = File(path).inputStream().use { it.readNBytes(2) }
    if (head.size < 2 || head[0] != 0xFF.toByte() || head[1] != 0xFB.toByte()) throw IOException("No audio")
  }

  fun getTrackFormat(index: Int) = MediaFormat()
  fun release() {}
}
