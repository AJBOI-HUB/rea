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

/** Song tags, read from the text after "TAGS:" in the file. */
class MediaMetadataRetriever {
  private var tags = emptyMap<Int, String>()
  val embeddedPicture: ByteArray? get() = tags[0]?.toByteArray()

  fun setDataSource(path: String) {
    val text = File(path).readText(Charsets.ISO_8859_1).substringAfter("TAGS:", "")
    tags = text.split(";").filter { "=" in it }.associate { it.substringBefore("=").toInt() to it.substringAfter("=") }
  }

  fun extractMetadata(key: Int): String? = tags[key]
  fun release() {}

  companion object {
    const val METADATA_KEY_ALBUM = 1
    const val METADATA_KEY_ARTIST = 2
    const val METADATA_KEY_GENRE = 6
    const val METADATA_KEY_TITLE = 7
    const val METADATA_KEY_YEAR = 8
  }
}
