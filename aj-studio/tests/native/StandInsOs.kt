@file:Suppress("PackageDirectoryMismatch")

package android.os

object SystemClock {
  @JvmStatic fun elapsedRealtime() = System.nanoTime() / 1_000_000
}
