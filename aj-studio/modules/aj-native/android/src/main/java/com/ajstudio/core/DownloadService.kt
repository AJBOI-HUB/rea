package com.ajstudio.core

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/** Keeps the process alive and shows progress while downloads are running. */
class DownloadService : Service() {
  private var lastStartId = 0
  private var wakeLock: PowerManager.WakeLock? = null
  private var lastUpdate = 0L

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    lastStartId = startId
    val type = if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC else 0
    ServiceCompat.startForeground(this, PROGRESS_ID, progressNotification(this), type)
    instance = this
    if (wakeLock == null) {
      wakeLock = (getSystemService(Context.POWER_SERVICE) as PowerManager)
        .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ajstudio:downloads")
        .apply { acquire(MAX_WAKE_MS) }
    }
    update(force = true)
    return START_NOT_STICKY
  }

  @Synchronized
  private fun update(force: Boolean) {
    if (DownloadEngine.snapshot().active == 0) {
      ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
      stopSelf(lastStartId)
      return
    }
    val now = SystemClock.elapsedRealtime()
    if (!force && now - lastUpdate < 1000) return
    lastUpdate = now
    post(this, PROGRESS_ID, progressNotification(this))
  }

  /** Android 15 limits how long this kind of service may run each day. */
  override fun onTimeout(startId: Int, fgsType: Int) {
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  override fun onDestroy() {
    instance = null
    wakeLock?.let { if (it.isHeld) it.release() }
    wakeLock = null
    super.onDestroy()
  }

  companion object {
    private const val PROGRESS_CHANNEL = "download_progress"
    private const val RESULT_CHANNEL = "download_results"
    private const val PROGRESS_ID = 41001
    private const val MAX_WAKE_MS = 3L * 60 * 60 * 1000

    @Volatile private var instance: DownloadService? = null

    internal fun start(context: Context) {
      createChannels(context)
      try {
        ContextCompat.startForegroundService(context, Intent(context, DownloadService::class.java))
      } catch (_: IllegalStateException) {
        // Android refuses new foreground services while the app is in the
        // background. The transfer still runs for as long as the process does.
      }
    }

    internal fun refresh() {
      instance?.update(force = false)
    }

    internal fun announce(context: Context, spec: DownloadSpec, failure: String?) {
      createChannels(context)
      val notification = NotificationCompat.Builder(context, RESULT_CHANNEL)
        .setSmallIcon(R.drawable.aj_ic_notification)
        .setColor(ACCENT)
        .setContentTitle(if (failure == null) "Ready to play offline" else "Download failed")
        .setContentText(if (failure == null) spec.title else "${spec.title}: $failure")
        .setAutoCancel(true)
        .setContentIntent(openApp(context))
        .setGroup("downloads")
        .build()
      post(context, spec.id.hashCode(), notification)
    }

    private const val ACCENT = 0xFFF2A93B.toInt()

    private fun progressNotification(context: Context): Notification {
      val now = DownloadEngine.snapshot()
      val percent = if (now.total > 0) (now.bytes * 100 / now.total).toInt() else 0
      val title = if (now.active > 1) "Downloading ${now.active} tracks" else "Downloading"
      return NotificationCompat.Builder(context, PROGRESS_CHANNEL)
        .setSmallIcon(R.drawable.aj_ic_notification)
        .setColor(ACCENT)
        .setContentTitle(title)
        .setContentText(now.title ?: "Preparing")
        .setProgress(100, percent, now.total <= 0)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setSilent(true)
        .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
        .setContentIntent(openApp(context))
        .build()
    }

    private fun openApp(context: Context): PendingIntent? =
      context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
        PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
      }

    private fun post(context: Context, id: Int, notification: Notification) {
      try {
        NotificationManagerCompat.from(context).notify(id, notification)
      } catch (_: SecurityException) {
        // The user declined notifications. Downloads work without them.
      }
    }

    private fun createChannels(context: Context) {
      if (Build.VERSION.SDK_INT < 26) return
      val manager = context.getSystemService(NotificationManager::class.java)
      manager.createNotificationChannel(
        NotificationChannel(PROGRESS_CHANNEL, "Download progress", NotificationManager.IMPORTANCE_LOW),
      )
      manager.createNotificationChannel(
        NotificationChannel(RESULT_CHANNEL, "Finished downloads", NotificationManager.IMPORTANCE_LOW),
      )
    }
  }
}
