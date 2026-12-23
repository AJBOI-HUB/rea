package com.ajstudio.core

import android.net.Uri
import androidx.media3.common.Player
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import kotlin.concurrent.thread

class DownloadRequest : Record {
  @Field var id: String = ""
  @Field var url: String = ""
  @Field var fileName: String = ""
  @Field var title: String = ""
  @Field var md5: String? = null
  @Field var artworkUrl: String? = null
}

class AjNativeModule : Module() {
  private val context
    get() = (appContext.reactContext ?: throw Exceptions.ReactContextLost()).applicationContext

  private val player by lazy { PlayerClient(context) { sendEvent("onPlayer", it) } }
  private val onDownload: (Map<String, Any?>) -> Unit = { sendEvent("onDownload", it) }

  override fun definition() = ModuleDefinition {
    Name("AjNative")

    Events("onDownload", "onPlayer")

    OnCreate {
      DownloadEngine.initialise(context)
      DownloadEngine.listener = onDownload
    }

    OnDestroy {
      if (DownloadEngine.listener === onDownload) DownloadEngine.listener = null
      player.release()
    }

    // Downloads

    AsyncFunction("enqueueDownload") { request: DownloadRequest ->
      DownloadEngine.enqueue(
        DownloadSpec(
          request.id, request.url, request.fileName, request.title, request.md5, request.artworkUrl,
        ),
      )
    }

    AsyncFunction("pauseDownload") { id: String -> DownloadEngine.pause(id) }

    AsyncFunction("cancelDownload") { id: String, fileName: String ->
      DownloadEngine.cancel(id, fileName)
    }

    AsyncFunction("activeDownloads") { DownloadEngine.activeIds() }

    // Files

    Function("fileUri") { name: String ->
      Uri.fromFile(MusicFiles.resolve(context, name)).toString()
    }

    /** Sizes of the finished files that are really on disk, keyed by name. */
    AsyncFunction("listFiles") {
      MusicFiles.directory(context).listFiles().orEmpty()
        .filter { it.isFile && it.length() > 0 }
        .associate { it.name to it.length().toDouble() }
    }

    AsyncFunction("probeFile") { name: String ->
      MusicFiles.probeAudio(MusicFiles.resolve(context, name))?.toDouble()
    }

    AsyncFunction("deleteFiles") { names: List<String> ->
      names.forEach { name ->
        val file = MusicFiles.resolve(context, name)
        MusicFiles.discardPartial(file)
        file.delete()
      }
    }

    // On its own thread, because a long mix would hold up the player's controls.
    AsyncFunction("importFile") { uri: String, displayName: String, promise: Promise ->
      thread(name = "import") {
        try {
          promise.resolve(
            MusicImporter.add(context, displayName) { context.contentResolver.openInputStream(Uri.parse(uri)) },
          )
        } catch (error: Exception) {
          promise.reject("ERR_IMPORT", error.message, error)
        }
      }
    }

    AsyncFunction("storageInfo") {
      val directory = MusicFiles.directory(context)
      mapOf(
        "freeBytes" to directory.usableSpace.toDouble(),
        "totalBytes" to directory.totalSpace.toDouble(),
      )
    }

    // Playback

    AsyncFunction("getPlayer") { promise: Promise ->
      player.use(promise) { player.describe(it, withQueue = true) }
    }

    AsyncFunction("setQueue") { items: List<QueueItem>, index: Int, positionMs: Double, play: Boolean, promise: Promise ->
      player.use(promise) {
        it.setMediaItems(items.map(QueueItem::toMediaItem), index, positionMs.toLong())
        it.prepare()
        it.playWhenReady = play
        null
      }
    }

    AsyncFunction("insertInQueue") { items: List<QueueItem>, next: Boolean, promise: Promise ->
      player.use(promise) {
        val at = if (next && it.mediaItemCount > 0) it.currentMediaItemIndex + 1 else it.mediaItemCount
        it.addMediaItems(at, items.map(QueueItem::toMediaItem))
        if (it.playbackState == Player.STATE_IDLE) it.prepare()
        null
      }
    }

    AsyncFunction("removeFromQueue") { index: Int, promise: Promise ->
      player.use(promise) {
        if (index in 0 until it.mediaItemCount) it.removeMediaItem(index)
        null
      }
    }

    AsyncFunction("jumpTo") { index: Int, promise: Promise ->
      player.use(promise) {
        if (index in 0 until it.mediaItemCount) {
          it.seekTo(index, 0)
          if (it.playbackState == Player.STATE_IDLE) it.prepare()
          it.play()
        }
        null
      }
    }

    AsyncFunction("play") { promise: Promise ->
      player.use(promise) {
        // Idle after an error, ended after the last track: both need a push.
        if (it.playbackState == Player.STATE_IDLE) it.prepare()
        if (it.playbackState == Player.STATE_ENDED) it.seekTo(0, 0)
        it.play()
        null
      }
    }

    AsyncFunction("pause") { promise: Promise -> player.use(promise) { it.pause(); null } }

    AsyncFunction("next") { promise: Promise -> player.use(promise) { it.seekToNext(); null } }

    AsyncFunction("previous") { promise: Promise -> player.use(promise) { it.seekToPrevious(); null } }

    AsyncFunction("seekTo") { positionMs: Double, promise: Promise ->
      player.use(promise) { it.seekTo(positionMs.toLong()); null }
    }

    AsyncFunction("setRepeat") { mode: String, promise: Promise ->
      player.use(promise) {
        it.repeatMode = when (mode) {
          "one" -> Player.REPEAT_MODE_ONE
          "all" -> Player.REPEAT_MODE_ALL
          else -> Player.REPEAT_MODE_OFF
        }
        null
      }
    }

    AsyncFunction("setShuffle") { enabled: Boolean, promise: Promise ->
      player.use(promise) { it.shuffleModeEnabled = enabled; null }
    }
  }
}
