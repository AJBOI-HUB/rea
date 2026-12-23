package com.ajstudio.core

import android.app.PendingIntent
import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.extractor.DefaultExtractorsFactory
import androidx.media3.session.DefaultMediaNotificationProvider
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture

/**
 * Hosts the player outside the UI so music survives minimising the app and
 * locking the screen. Media3 supplies the notification and lock-screen controls.
 */
@OptIn(UnstableApi::class)
class PlaybackService : MediaSessionService() {
  private var session: MediaSession? = null

  override fun onCreate() {
    super.onCreate()
    val http = DefaultHttpDataSource.Factory()
      .setUserAgent(DownloadEngine.USER_AGENT)
      .setConnectTimeoutMs(20_000)
      .setReadTimeoutMs(20_000)
    val extractors = DefaultExtractorsFactory().setConstantBitrateSeekingEnabled(true)
    val player = ExoPlayer.Builder(this)
      .setMediaSourceFactory(DefaultMediaSourceFactory(DefaultDataSource.Factory(this, http), extractors))
      .setAudioAttributes(
        AudioAttributes.Builder()
          .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
          .setUsage(C.USAGE_MEDIA)
          .build(),
        true,
      )
      .setHandleAudioBecomingNoisy(true)
      .setWakeMode(C.WAKE_MODE_NETWORK)
      .build()

    val builder = MediaSession.Builder(this, player).setCallback(SessionCallback())
    packageManager.getLaunchIntentForPackage(packageName)?.let {
      builder.setSessionActivity(PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE))
    }
    session = builder.build()
    setMediaNotificationProvider(
      DefaultMediaNotificationProvider(this).apply { setSmallIcon(R.drawable.aj_ic_notification) },
    )
  }

  override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? = session

  override fun onDestroy() {
    session?.run {
      player.release()
      release()
    }
    session = null
    super.onDestroy()
  }

  /**
   * URIs do not cross the controller boundary, so they travel as request
   * metadata. Only this app may add media to the queue.
   */
  private inner class SessionCallback : MediaSession.Callback {
    override fun onAddMediaItems(
      mediaSession: MediaSession,
      controller: MediaSession.ControllerInfo,
      mediaItems: MutableList<MediaItem>,
    ): ListenableFuture<MutableList<MediaItem>> {
      if (controller.packageName != packageName) {
        return Futures.immediateFailedFuture(SecurityException("Only AJ Studio can add media"))
      }
      val resolved = mediaItems.map { item ->
        item.buildUpon().setUri(item.requestMetadata.mediaUri ?: Uri.EMPTY).build()
      }
      return Futures.immediateFuture(resolved.toMutableList())
    }
  }
}
