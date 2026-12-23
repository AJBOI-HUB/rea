@file:Suppress("PackageDirectoryMismatch", "UNUSED_PARAMETER")

// The few Android classes DownloadEngine touches, so its real code runs on a
// desktop JVM. MediaExtractor only recognises an MP3 frame header here.

package android.content

import java.io.File

open class Context(val filesDir: File)
