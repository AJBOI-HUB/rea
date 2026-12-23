@file:Suppress("PackageDirectoryMismatch", "UNUSED_PARAMETER")

package com.ajstudio.core

import android.content.Context

internal object DownloadService {
  fun start(context: Context) {}
  fun refresh() {}
  fun announce(context: Context, spec: DownloadSpec, failure: String?) {}
}
