@file:Suppress("PackageDirectoryMismatch")

package com.ajstudio.core

import android.content.Context
import com.sun.net.httpserver.HttpExchange
import com.sun.net.httpserver.HttpsConfigurator
import com.sun.net.httpserver.HttpsServer
import java.io.File
import java.net.InetSocketAddress
import java.nio.file.Files
import java.security.KeyStore
import java.security.MessageDigest
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.KeyManagerFactory
import javax.net.ssl.SSLContext
import javax.net.ssl.TrustManagerFactory
import kotlin.random.Random
import kotlin.system.exitProcess

/** Runs the real DownloadEngine against a local HTTPS server that misbehaves. */
private val song = Random(1).nextBytes(1_500_000).also {
  it[0] = 0xFF.toByte()
  it[1] = 0xFB.toByte()
}
private val songMd5 = MessageDigest.getInstance("MD5").digest(song).joinToString("") { "%02x".format(it) }

private val events = CopyOnWriteArrayList<Map<String, Any?>>()
private lateinit var server: HttpsServer
private lateinit var folder: File
private var passed = 0
private var failed = 0

private fun check(what: String, ok: Boolean) {
  if (!ok) throw AssertionError(what)
}

private fun test(name: String, body: (path: String) -> Unit) {
  val id = "t${passed + failed}"
  events.clear()
  try {
    body(id)
    passed++
    println("ok    $name")
  } catch (error: Throwable) {
    failed++
    println("FAIL  $name: $error")
    events.takeLast(5).forEach { println("      $it") }
  }
}

private fun serve(path: String, handler: (HttpExchange) -> Unit) {
  server.createContext("/$path") { exchange -> exchange.use(handler) }
}

private fun url(path: String) = "https://localhost:${server.address.port}/$path"

private fun spec(id: String, md5: String? = null, url: String = url(id)) =
  DownloadSpec(id, url, "$id.mp3", "Song $id", md5, null)

private fun send(exchange: HttpExchange, from: Int = 0, until: Int = song.size, pauseMs: Long = 0) {
  if (from > 0) exchange.responseHeaders["Content-Range"] = "bytes $from-${song.size - 1}/${song.size}"
  exchange.sendResponseHeaders(if (from > 0) 206 else 200, (song.size - from).toLong())
  var at = from
  while (at < until) {
    val size = minOf(50_000, until - at)
    exchange.responseBody.write(song, at, size)
    exchange.responseBody.flush()
    at += size
    if (pauseMs > 0) Thread.sleep(pauseMs)
  }
}

private fun offsetOf(exchange: HttpExchange) =
  exchange.requestHeaders.getFirst("Range")?.removePrefix("bytes=")?.removeSuffix("-")?.toInt() ?: 0

private fun importTests() {
  val phone = Context(File(folder, "phone"))
  val music = MusicFiles.directory(phone)
  val file = byteArrayOf(0xFF.toByte(), 0xFB.toByte()) + ByteArray(600_000) + "TAGS:7=Song;2=Singer;0=cover".toByteArray()
  val hash = MessageDigest.getInstance("MD5").digest(file).joinToString("") { "%02x".format(it) }

  test("adds a picked song with its tags and cover") {
    val result = MusicImporter.add(phone, "My Song.MP3") { file.inputStream() }
    val name = "phone-$hash.mp3"
    check("result was $result", result["fileName"] == name && result["md5"] == hash)
    check("tags", result["title"] == "Song" && result["artist"] == "Singer" && result["album"] == null)
    check("saved bytes", File(music, name).readBytes().contentEquals(file))
    check("cover", File(music, result["artworkFile"] as String).readText() == "cover")
  }

  test("adding the same song again keeps one copy") {
    val result = MusicImporter.add(phone, "other name.mp3") { file.inputStream() }
    check("result was $result", result["fileName"] == "phone-$hash.mp3")
    check("files", music.list()!!.size == 2)
  }

  test("refuses files it can't use and leaves nothing behind") {
    fun code(open: () -> java.io.InputStream?) = MusicImporter.add(phone, "x.mp3", open)["errorCode"]
    check("not audio", code { "hello".byteInputStream() } == "unsupported")
    check("gone", code { null } == "unreadable")
    check("no access", code { throw SecurityException() } == "unreadable")
    check("read error", code { throw java.io.IOException("lost") } == "unreadable")
    check("full", code { throw java.io.IOException("write failed: ENOSPC") } == "no_space")
    check("files", music.list()!!.size == 2)
  }

  test("ignores an unsafe file ending") {
    val result = MusicImporter.add(phone, "song.mp3/../../x") { (file + 1).inputStream() }
    check("result was $result", Regex("phone-[0-9a-f]{32}\\.mp3").matches(result["fileName"] as String))
  }
}

private fun waitFor(what: String, seconds: Int = 40, ready: () -> Boolean) {
  val until = System.currentTimeMillis() + seconds * 1000
  while (!ready()) {
    if (System.currentTimeMillis() > until) throw AssertionError("Timed out waiting for $what")
    Thread.sleep(20)
  }
}

private fun outcome(id: String): Map<String, Any?> {
  fun find() = events.lastOrNull { it["id"] == id && it["status"] in setOf("completed", "failed", "paused", "cancelled") }
  waitFor("the outcome of $id") { find() != null }
  return find()!!
}

private fun file(name: String) = File(folder, "music/$name")

private fun checkFinished(id: String) {
  check("completed, got ${outcome(id)}", outcome(id)["status"] == "completed")
  check("bytes match", file("$id.mp3").readBytes().contentEquals(song))
  check("no partial files", !file("$id.mp3.part").exists() && !file("$id.mp3.etag").exists())
}

private fun checkFailed(id: String, code: String) {
  val result = outcome(id)
  check("failed with $code, got $result", result["status"] == "failed" && result["errorCode"] == code)
  check("has a message", (result["errorMessage"] as String).length > 10)
  check("no finished file", !file("$id.mp3").exists())
}

fun main(args: Array<String>) {
  val password = "changeit".toCharArray()
  val keys = KeyStore.getInstance("PKCS12").apply { File(args[0]).inputStream().use { load(it, password) } }
  val trusted = KeyStore.getInstance("PKCS12").apply {
    load(null)
    setCertificateEntry("local", keys.getCertificate(keys.aliases().nextElement()))
  }
  val tls = SSLContext.getInstance("TLS").apply {
    init(
      KeyManagerFactory.getInstance("SunX509").apply { init(keys, password) }.keyManagers,
      TrustManagerFactory.getInstance("PKIX").apply { init(trusted) }.trustManagers,
      null,
    )
  }
  HttpsURLConnection.setDefaultSSLSocketFactory(tls.socketFactory)
  server = HttpsServer.create(InetSocketAddress("localhost", 0), 0).apply {
    httpsConfigurator = HttpsConfigurator(tls)
    executor = Executors.newCachedThreadPool()
    start()
  }
  folder = Files.createTempDirectory("aj-engine").toFile()
  DownloadEngine.initialise(Context(folder))
  DownloadEngine.listener = { events.add(it) }

  test("saves a complete, checksummed file and reports progress") { id ->
    serve(id) { send(it, pauseMs = 30) }
    DownloadEngine.enqueue(spec(id, songMd5))
    checkFinished(id)
    check("progress", events.count { it["status"] == "running" && it["bytes"] as Double > 0 } >= 2)
  }

  test("continues from the same byte after the connection drops") { id ->
    val offsets = CopyOnWriteArrayList<Int>()
    serve(id) {
      it.responseHeaders["ETag"] = "\"v1\""
      offsets.add(offsetOf(it))
      if (offsets.size == 1) send(it, until = 700_000) else {
        check("If-Range", it.requestHeaders.getFirst("If-Range") == "\"v1\"")
        send(it, from = offsetOf(it))
      }
    }
    DownloadEngine.enqueue(spec(id))
    checkFinished(id)
    check("resumed, got $offsets", offsets.size == 2 && offsets[1] > 0)
  }

  test("starts again when the file changed on the server") { id ->
    val calls = AtomicInteger()
    serve(id) {
      it.responseHeaders["ETag"] = "\"v${calls.incrementAndGet()}\""
      send(it, until = if (calls.get() == 1) 700_000 else song.size)
    }
    DownloadEngine.enqueue(spec(id))
    checkFinished(id)
  }

  test("pauses, keeps the partial file and resumes it") { id ->
    val offsets = CopyOnWriteArrayList<Int>()
    serve(id) {
      it.responseHeaders["ETag"] = "\"v1\""
      offsets.add(offsetOf(it))
      send(it, from = offsetOf(it), pauseMs = if (offsets.size == 1) 60 else 0)
    }
    DownloadEngine.enqueue(spec(id))
    waitFor("some bytes") { file("$id.mp3.part").length() > 200_000 }
    DownloadEngine.pause(id)
    check("paused", outcome(id)["status"] == "paused")
    check("partial kept", file("$id.mp3.part").length() > 200_000)
    events.clear()
    DownloadEngine.enqueue(spec(id))
    checkFinished(id)
    check("resumed, got $offsets", offsets.last() > 200_000)
  }

  test("resuming straight after a pause isn't lost") { id ->
    serve(id) {
      it.responseHeaders["ETag"] = "\"v1\""
      send(it, from = offsetOf(it), pauseMs = 20)
    }
    DownloadEngine.enqueue(spec(id))
    waitFor("some bytes") { file("$id.mp3.part").length() > 100_000 }
    DownloadEngine.pause(id)
    DownloadEngine.enqueue(spec(id))
    waitFor("completion") { events.any { it["status"] == "completed" } }
    checkFinished(id)
  }

  test("cancelling removes everything") { id ->
    serve(id) { send(it, pauseMs = 60) }
    DownloadEngine.enqueue(spec(id))
    waitFor("some bytes") { file("$id.mp3.part").length() > 100_000 }
    DownloadEngine.cancel(id, "$id.mp3")
    check("cancelled", outcome(id)["status"] == "cancelled")
    check("nothing left", folder.walk().none { it.name.startsWith("$id.") })
  }

  test("retries a server problem and succeeds") { id ->
    val calls = AtomicInteger()
    serve(id) { if (calls.incrementAndGet() == 1) it.sendResponseHeaders(503, -1) else send(it) }
    DownloadEngine.enqueue(spec(id))
    checkFinished(id)
  }

  test("rejects a file that doesn't match its checksum") { id ->
    serve(id) { send(it) }
    DownloadEngine.enqueue(spec(id, md5 = "0".repeat(32)))
    checkFailed(id, "corrupt")
    check("nothing left", folder.walk().none { it.name.startsWith("$id.") })
  }

  test("rejects a web page sent instead of music") { id ->
    serve(id) {
      it.responseHeaders["Content-Type"] = "text/html"
      send(it)
    }
    DownloadEngine.enqueue(spec(id))
    checkFailed(id, "not_audio")
  }

  test("rejects a file the phone can't open") { id ->
    serve(id) {
      it.sendResponseHeaders(200, 5)
      it.responseBody.write("hello".toByteArray())
    }
    DownloadEngine.enqueue(spec(id))
    checkFailed(id, "unsupported")
  }

  for ((status, code) in listOf(403 to "forbidden", 404 to "not_found", 302 to "http")) {
    test("explains status $status") { id ->
      serve(id) {
        if (status == 302) it.responseHeaders["Location"] = "http://localhost/insecure.mp3"
        it.sendResponseHeaders(status, -1)
      }
      DownloadEngine.enqueue(spec(id))
      checkFailed(id, code)
    }
  }

  test("refuses plain http and unsafe file names") { id ->
    check("http", runCatching { DownloadEngine.enqueue(spec(id, url = "http://localhost/a")) }.isFailure)
    for (name in listOf("../a.mp3", "a/b.mp3", ".hidden", "a..mp3", ""))
      check(name, runCatching { DownloadEngine.enqueue(spec(id).copy(fileName = name)) }.isFailure)
    check("nothing queued", DownloadEngine.activeIds().isEmpty())
  }

  test("runs two at a time, once each") { id ->
    val now = AtomicInteger()
    val most = AtomicInteger()
    val calls = AtomicInteger()
    val names = (1..5).map { "$id-$it" }
    for (name in names) serve(name) {
      calls.incrementAndGet()
      most.accumulateAndGet(now.incrementAndGet(), ::maxOf)
      send(it, pauseMs = 5)
      now.decrementAndGet()
    }
    for (name in names) check("queued", DownloadEngine.enqueue(spec(name)))
    check("duplicate refused", !DownloadEngine.enqueue(spec(names[4])))
    for (name in names) checkFinished(name)
    check("parallel was $most", most.get() == 2)
    check("requests were $calls", calls.get() == 5)
  }

  test("gives up on a dead connection with a network error") { id ->
    DownloadEngine.enqueue(spec(id, url = "https://localhost:1/$id"))
    checkFailed(id, "network")
  }

  importTests()

  folder.deleteRecursively()
  println("$passed passed, $failed failed")
  exitProcess(if (failed == 0) 0 else 1)
}
