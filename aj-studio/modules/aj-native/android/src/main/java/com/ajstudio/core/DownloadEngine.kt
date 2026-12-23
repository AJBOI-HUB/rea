package com.ajstudio.core

import android.content.Context
import android.os.SystemClock
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL
import java.net.UnknownHostException
import java.security.MessageDigest
import java.util.concurrent.Executors

internal data class DownloadSpec(
  val id: String,
  val url: String,
  val fileName: String,
  val title: String,
  val md5: String?,
  val artworkUrl: String?,
)

private enum class Stop { PAUSE, CANCEL }

private class Stopped : Exception()

private class DownloadFailure(
  val code: String,
  message: String,
  val retryable: Boolean = false,
  val retryAfterMs: Long? = null,
) : Exception(message)

/**
 * Transfers files over HTTPS with a bounded queue. A track is only reported as
 * completed after its size, its checksum (when the catalogue publishes one) and
 * its audio track have been checked on disk.
 */
internal object DownloadEngine {
  const val USER_AGENT = "AJStudio/1.0 (Android; +https://github.com/AJBOI-HUB/rea)"
  private const val MAX_PARALLEL = 2
  private const val MAX_ATTEMPTS = 4
  private const val PROGRESS_INTERVAL_MS = 400L
  private const val SPACE_MARGIN = 32L * 1024 * 1024
  private const val MAX_ARTWORK_BYTES = 6L * 1024 * 1024

  private class Job(var spec: DownloadSpec) {
    @Volatile var running = false
    @Volatile var stop: Stop? = null
    @Volatile var connection: HttpURLConnection? = null
    @Volatile var bytes = 0L
    @Volatile var total = 0L
    var restart: DownloadSpec? = null
  }

  data class Snapshot(val active: Int, val title: String?, val bytes: Long, val total: Long)

  private val lock = Any()
  private val jobs = LinkedHashMap<String, Job>()
  private val workers = Executors.newCachedThreadPool()
  private lateinit var context: Context

  @Volatile var listener: ((Map<String, Any?>) -> Unit)? = null

  fun initialise(appContext: Context) {
    context = appContext
  }

  /** Returns false when the same track is already queued or running. */
  fun enqueue(spec: DownloadSpec): Boolean {
    require(spec.url.startsWith("https://")) { "Only HTTPS downloads are allowed" }
    MusicFiles.resolve(context, spec.fileName)
    synchronized(lock) {
      val existing = jobs[spec.id]
      if (existing != null) {
        if (existing.stop == null) return false
        // The worker is still winding down from a pause or cancel.
        existing.restart = spec
      } else {
        jobs[spec.id] = Job(spec)
      }
    }
    emit(spec.id, "queued")
    DownloadService.start(context)
    pump()
    return true
  }

  fun pause(id: String): Boolean = stop(id, Stop.PAUSE)

  /** Stops the transfer and removes the partial file. */
  fun cancel(id: String, fileName: String): Boolean {
    if (stop(id, Stop.CANCEL)) return true
    MusicFiles.discardPartial(MusicFiles.resolve(context, fileName))
    emit(id, "cancelled")
    return true
  }

  fun activeIds(): List<String> = synchronized(lock) { jobs.keys.toList() }

  fun snapshot(): Snapshot = synchronized(lock) {
    val running = jobs.values.filter { it.running }
    Snapshot(
      active = jobs.size,
      title = running.firstOrNull()?.spec?.title,
      bytes = running.sumOf { it.bytes },
      total = if (running.any { it.total <= 0 }) 0 else running.sumOf { it.total },
    )
  }

  private fun stop(id: String, how: Stop): Boolean {
    val connection: HttpURLConnection?
    synchronized(lock) {
      val job = jobs[id] ?: return false
      job.restart = null
      job.stop = how
      if (!job.running) {
        jobs.remove(id)
        if (how == Stop.CANCEL) {
          MusicFiles.discardPartial(MusicFiles.resolve(context, job.spec.fileName))
        }
        connection = null
      } else {
        connection = job.connection
      }
    }
    if (connection != null) {
      runCatching { connection.disconnect() }
    } else {
      val stillRunning = synchronized(lock) { jobs[id]?.running == true }
      if (!stillRunning) emit(id, if (how == Stop.PAUSE) "paused" else "cancelled")
    }
    DownloadService.refresh()
    return true
  }

  private fun pump() {
    synchronized(lock) {
      var free = MAX_PARALLEL - jobs.values.count { it.running }
      for (job in jobs.values) {
        if (free <= 0) break
        if (job.running) continue
        job.running = true
        free--
        workers.execute { run(job) }
      }
    }
  }

  private fun run(job: Job) {
    val spec = job.spec
    val target = MusicFiles.resolve(context, spec.fileName)
    var event: () -> Unit
    var completed = false
    try {
      emit(spec.id, "running", job)
      transferWithRetry(job, target)
      val duration = verifyAndPublish(job, target)
      completed = true
      val artwork = spec.artworkUrl?.let { fetchArtwork(it, spec.fileName) }
      event = {
        emit(
          spec.id, "completed", job,
          mapOf("durationMs" to duration.toDouble(), "artworkFile" to artwork),
        )
      }
      DownloadService.announce(context, spec, null)
    } catch (_: Stopped) {
      val cancelled = job.stop == Stop.CANCEL
      if (cancelled) MusicFiles.discardPartial(target)
      event = { emit(spec.id, if (cancelled) "cancelled" else "paused", job) }
    } catch (failure: DownloadFailure) {
      event = { emitFailure(job, failure) }
      DownloadService.announce(context, spec, failure.message)
    } catch (error: Exception) {
      val failure = DownloadFailure("unknown", error.message ?: "The download stopped unexpectedly.")
      event = { emitFailure(job, failure) }
      DownloadService.announce(context, spec, failure.message)
    }
    val restart = synchronized(lock) {
      jobs.remove(spec.id)
      // A restart requested after the file was already published is moot.
      job.restart?.takeUnless { completed }?.also { jobs[spec.id] = Job(it) }
    }
    if (restart == null) event()
    pump()
    DownloadService.refresh()
  }

  private fun transferWithRetry(job: Job, target: File) {
    var failures = 0
    while (true) {
      val before = MusicFiles.partOf(target).length()
      try {
        transfer(job, target)
        return
      } catch (failure: DownloadFailure) {
        if (job.stop != null) throw Stopped()
        // Progress since the last failure means the link is weak, not broken.
        failures = if (MusicFiles.partOf(target).length() > before + 256 * 1024) 1 else failures + 1
        if (!failure.retryable || failures >= MAX_ATTEMPTS) throw failure
        waitBeforeRetry(job, failure.retryAfterMs ?: (1500L shl failures))
      }
    }
  }

  private fun waitBeforeRetry(job: Job, delayMs: Long) {
    val until = SystemClock.elapsedRealtime() + delayMs.coerceAtMost(30_000)
    while (SystemClock.elapsedRealtime() < until) {
      if (job.stop != null) throw Stopped()
      Thread.sleep(200)
    }
  }

  private fun transfer(job: Job, target: File) {
    val part = MusicFiles.partOf(target)
    val validatorFile = MusicFiles.validatorOf(target)
    val validator = if (validatorFile.isFile) validatorFile.readText() else ""
    // Appending is only safe if the server can prove the file is unchanged or
    // a published checksum will catch a mismatch afterwards.
    if (part.length() > 0 && validator.isEmpty() && job.spec.md5 == null) part.delete()
    val offset = part.length()

    val connection = URL(job.spec.url).openConnection() as HttpURLConnection
    job.connection = connection
    try {
      if (job.stop != null) throw Stopped()
      connection.connectTimeout = 20_000
      connection.readTimeout = 30_000
      connection.setRequestProperty("User-Agent", USER_AGENT)
      connection.setRequestProperty("Accept-Encoding", "identity")
      if (offset > 0) {
        connection.setRequestProperty("Range", "bytes=$offset-")
        if (job.spec.md5 == null) connection.setRequestProperty("If-Range", validator)
      }

      val status = connection.responseCode
      if (connection.url.protocol != "https") {
        throw DownloadFailure("insecure", "The source redirected to an insecure address.")
      }
      if (status == 416) {
        val complete = connection.getHeaderField("Content-Range")?.substringAfterLast('/')?.toLongOrNull()
        if (complete != null && complete == offset) return
        MusicFiles.discardPartial(target)
        throw DownloadFailure("interrupted", "The partial file was out of date.", retryable = true)
      }
      requireSuccess(status, connection)

      val type = connection.contentType.orEmpty().lowercase()
      if (type.startsWith("text/") || type.contains("json") || type.contains("xml")) {
        throw DownloadFailure("not_audio", "The source sent a web page instead of an audio file.")
      }

      val resumed = status == 206 && offset > 0
      val length = connection.contentLengthLong
      job.bytes = if (resumed) offset else 0
      job.total = when {
        resumed -> connection.getHeaderField("Content-Range")?.substringAfterLast('/')?.toLongOrNull()
          ?: if (length > 0) offset + length else 0
        length > 0 -> length
        else -> 0
      }
      val tag = connection.getHeaderField("ETag")?.takeUnless { it.startsWith("W/") }
        ?: connection.getHeaderField("Last-Modified")
      if (tag != null) validatorFile.writeText(tag) else validatorFile.delete()

      val needed = (job.total - job.bytes).coerceAtLeast(0)
      if (part.parentFile!!.usableSpace < needed + SPACE_MARGIN) throw noSpace()

      copy(job, connection, part, resumed)

      if (job.total > 0 && part.length() < job.total) {
        throw DownloadFailure("interrupted", "The connection dropped before the file finished.", retryable = true)
      }
      if (job.total > 0 && part.length() > job.total) {
        MusicFiles.discardPartial(target)
        throw DownloadFailure("corrupt", "The file was larger than the source reported.", retryable = true)
      }
    } catch (error: IOException) {
      if (job.stop != null) throw Stopped()
      throw describe(error)
    } finally {
      job.connection = null
      connection.disconnect()
    }
  }

  private fun requireSuccess(status: Int, connection: HttpURLConnection) {
    when (status) {
      200, 206 -> return
      401, 403 -> throw DownloadFailure("forbidden", "The source refused this download.")
      404, 410 -> throw DownloadFailure("not_found", "The source no longer has this file.")
      429 -> throw DownloadFailure(
        "busy", "The source is limiting downloads. Try again in a few minutes.", retryable = true,
        retryAfterMs = connection.getHeaderField("Retry-After")?.toLongOrNull()?.times(1000),
      )
      in 500..599 -> throw DownloadFailure("server", "The source is having problems (error $status).", retryable = true)
      else -> throw DownloadFailure("http", "The source answered with error $status.")
    }
  }

  private fun copy(job: Job, connection: HttpURLConnection, part: File, append: Boolean) {
    connection.inputStream.use { input ->
      FileOutputStream(part, append).use { output ->
        val buffer = ByteArray(64 * 1024)
        var lastReport = 0L
        while (true) {
          if (job.stop != null) throw Stopped()
          val read = input.read(buffer)
          if (read < 0) break
          output.write(buffer, 0, read)
          job.bytes += read
          val now = SystemClock.elapsedRealtime()
          if (now - lastReport >= PROGRESS_INTERVAL_MS) {
            lastReport = now
            emit(job.spec.id, "running", job)
            DownloadService.refresh()
          }
        }
        output.fd.sync()
      }
    }
  }

  private fun verifyAndPublish(job: Job, target: File): Long {
    val part = MusicFiles.partOf(target)
    job.spec.md5?.let { expected ->
      if (!md5(part).equals(expected, ignoreCase = true)) {
        MusicFiles.discardPartial(target)
        throw DownloadFailure("corrupt", "The file did not match the source's checksum. Try again.")
      }
    }
    val duration = MusicFiles.probeAudio(part) ?: run {
      MusicFiles.discardPartial(target)
      throw DownloadFailure("unsupported", "Android cannot play this audio format.")
    }
    if (job.stop != null) throw Stopped()
    target.delete()
    if (!part.renameTo(target)) {
      throw DownloadFailure("storage", "The finished file could not be saved.")
    }
    MusicFiles.validatorOf(target).delete()
    job.bytes = target.length()
    job.total = target.length()
    return duration
  }

  private fun md5(file: File): String {
    val digest = MessageDigest.getInstance("MD5")
    file.inputStream().use { input ->
      val buffer = ByteArray(64 * 1024)
      while (true) {
        val read = input.read(buffer)
        if (read < 0) break
        digest.update(buffer, 0, read)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  /** Artwork is optional: a failure here never fails the track. */
  private fun fetchArtwork(url: String, audioName: String): String? {
    if (!url.startsWith("https://")) return null
    val name = "$audioName.art"
    val target = MusicFiles.resolve(context, name)
    val part = MusicFiles.partOf(target)
    return try {
      val connection = URL(url).openConnection() as HttpURLConnection
      connection.connectTimeout = 10_000
      connection.readTimeout = 10_000
      connection.setRequestProperty("User-Agent", USER_AGENT)
      try {
        if (connection.responseCode != 200 || !connection.contentType.orEmpty().startsWith("image/")) return null
        var size = 0L
        connection.inputStream.use { input ->
          part.outputStream().use { output ->
            val buffer = ByteArray(16 * 1024)
            while (true) {
              val read = input.read(buffer)
              if (read < 0) break
              size += read
              if (size > MAX_ARTWORK_BYTES) return null
              output.write(buffer, 0, read)
            }
          }
        }
        if (size > 0 && part.renameTo(target)) name else null
      } finally {
        connection.disconnect()
      }
    } catch (_: IOException) {
      null
    } finally {
      part.delete()
    }
  }

  private fun describe(error: IOException): DownloadFailure = when {
    error.message.orEmpty().contains("ENOSPC") -> noSpace()
    error is UnknownHostException ->
      DownloadFailure("network", "No internet connection. The download will resume when you're back online.", retryable = true)
    error is SocketTimeoutException ->
      DownloadFailure("network", "The connection is too slow right now.", retryable = true)
    else -> DownloadFailure("network", "The connection was lost.", retryable = true)
  }

  private fun noSpace() =
    DownloadFailure("no_space", "Not enough storage. Free up some space and try again.")

  private fun emitFailure(job: Job, failure: DownloadFailure) = emit(
    job.spec.id, "failed", job,
    mapOf("errorCode" to failure.code, "errorMessage" to failure.message),
  )

  private fun emit(id: String, status: String, job: Job? = null, extra: Map<String, Any?> = emptyMap()) {
    listener?.invoke(
      mapOf(
        "id" to id,
        "status" to status,
        "bytes" to job?.bytes?.toDouble(),
        "total" to job?.total?.toDouble(),
      ) + extra,
    )
  }
}
