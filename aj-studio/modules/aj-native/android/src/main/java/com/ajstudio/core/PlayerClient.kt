package com.ajstudio.core

import android.content.ComponentName
import android.content.Context
import android.net.Uri
import androidx.core.content.ContextCompat
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import expo.modules.kotlin.Promise
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class QueueItem : Record {
  @Field var id: String = ""
  @Field var uri: String = ""
  @Field var title: String = ""
  @Field var artist: String = ""
  @Field var album: String? = null
  @Field var artworkUri: String? = null

  internal fun toMediaItem(): MediaItem = MediaItem.Builder()
    .setMediaId(id)
    .setRequestMetadata(MediaItem.RequestMetadata.Builder().setMediaUri(Uri.parse(uri)).build())
    .setMediaMetadata(
      MediaMetadata.Builder()
        .setTitle(title)
        .setArtist(artist)
        .setAlbumTitle(album)
        .setArtworkUri(artworkUri?.let(Uri::parse))
        .setIsPlayable(true)
        .setIsBrowsable(false)
        .setMediaType(MediaMetadata.MEDIA_TYPE_MUSIC)
        .build(),
    )
    .build()
}

/** Talks to [PlaybackService] on the main thread and reports state changes. */
internal class PlayerClient(
  private val context: Context,
  private val emit: (Map<String, Any?>) -> Unit,
) {
  private val main = ContextCompat.getMainExecutor(context)
  private var connection: ListenableFuture<MediaController>? = null

  private val events = object : Player.Listener {
    override fun onEvents(player: Player, events: Player.Events) {
      emit(describe(player, events.contains(Player.EVENT_TIMELINE_CHANGED)))
    }

    override fun onPlayerError(error: PlaybackException) {
      emit(mapOf("errorCode" to classify(error)))
    }
  }

  fun use(promise: Promise, action: (MediaController) -> Any?) {
    main.execute {
      val pending = connection ?: connect().also { connection = it }
      pending.addListener(
        {
          try {
            promise.resolve(action(pending.get()))
          } catch (error: Exception) {
            promise.reject("ERR_PLAYER", error.message ?: "The player is not available", error)
          }
        },
        main,
      )
    }
  }

  fun release() {
    main.execute {
      connection?.let { MediaController.releaseFuture(it) }
      connection = null
    }
  }

  private fun connect(): ListenableFuture<MediaController> {
    val token = SessionToken(context, ComponentName(context, PlaybackService::class.java))
    val future = MediaController.Builder(context, token)
      .setListener(object : MediaController.Listener {
        override fun onDisconnected(controller: MediaController) {
          connection = null
        }
      })
      .buildAsync()
    future.addListener(
      {
        try {
          future.get().addListener(events)
        } catch (_: Exception) {
          connection = null
        }
      },
      main,
    )
    return future
  }

  fun describe(player: Player, withQueue: Boolean): Map<String, Any?> {
    val state = mutableMapOf<String, Any?>(
      "index" to player.currentMediaItemIndex,
      "trackId" to player.currentMediaItem?.mediaId,
      "isPlaying" to player.isPlaying,
      "playWhenReady" to player.playWhenReady,
      "playback" to when (player.playbackState) {
        Player.STATE_BUFFERING -> "buffering"
        Player.STATE_READY -> "ready"
        Player.STATE_ENDED -> "ended"
        else -> "idle"
      },
      "positionMs" to player.currentPosition.coerceAtLeast(0).toDouble(),
      "durationMs" to (if (player.duration == C.TIME_UNSET) 0.0 else player.duration.toDouble()),
      "repeat" to when (player.repeatMode) {
        Player.REPEAT_MODE_ONE -> "one"
        Player.REPEAT_MODE_ALL -> "all"
        else -> "off"
      },
      "shuffle" to player.shuffleModeEnabled,
    )
    if (withQueue) {
      state["queue"] = (0 until player.mediaItemCount).map { player.getMediaItemAt(it).mediaId }
    }
    return state
  }

  private fun classify(error: PlaybackException): String = when (error.errorCode) {
    PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED,
    PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT,
    -> "network"
    PlaybackException.ERROR_CODE_IO_BAD_HTTP_STATUS -> "unavailable"
    PlaybackException.ERROR_CODE_IO_FILE_NOT_FOUND -> "missing_file"
    in 3000..4999 -> "unsupported"
    else -> "unknown"
  }
}
