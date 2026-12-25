package ai.ajmovie.assistant.net

import ai.ajmovie.assistant.core.ALog
import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/**
 * Minimal dependency-free HTTP client (HttpURLConnection).
 *
 * No third-party networking stack: the APK stays tiny and every byte on the wire is
 * visible in one file. Everything runs on a worker thread supplied by the caller.
 */
object Http {

    data class Response(val code: Int, val body: String) {
        val ok: Boolean get() = code in 200..299
        fun json(): JSONObject? = runCatching { JSONObject(body) }.getOrNull()
        fun describe(): String = if (ok) "HTTP $code" else "HTTP $code: ${body.take(180)}"
    }

    private const val CONNECT_TIMEOUT = 15_000
    private const val READ_TIMEOUT = 60_000

    fun isOnline(context: Context): Boolean {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return false
        val net = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(net) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    fun get(url: String, headers: Map<String, String> = emptyMap()): Response {
        val conn = open(url, "GET", headers)
        return read(conn)
    }

    fun postJson(url: String, body: JSONObject, headers: Map<String, String> = emptyMap()): Response {
        val conn = open(url, "POST", headers + mapOf("Content-Type" to "application/json"))
        conn.doOutput = true
        conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
        return read(conn)
    }

    fun postForm(url: String, fields: Map<String, String>, headers: Map<String, String> = emptyMap()): Response {
        val conn = open(url, "POST", headers + mapOf("Content-Type" to "application/x-www-form-urlencoded"))
        conn.doOutput = true
        val payload = fields.entries.joinToString("&") { (k, v) ->
            URLEncoder.encode(k, "UTF-8") + "=" + URLEncoder.encode(v, "UTF-8")
        }
        conn.outputStream.use { it.write(payload.toByteArray(Charsets.UTF_8)) }
        return read(conn)
    }

    /**
     * multipart/form-data upload (used for OpenAI-compatible /audio/transcriptions).
     */
    fun postMultipart(
        url: String,
        fields: Map<String, String>,
        fileField: String,
        fileName: String,
        mimeType: String,
        fileBytes: ByteArray,
        headers: Map<String, String> = emptyMap()
    ): Response {
        val boundary = "----AJMovieBoundary" + System.nanoTime()
        val conn = open(url, "POST", headers + mapOf("Content-Type" to "multipart/form-data; boundary=$boundary"))
        conn.doOutput = true
        conn.setChunkedStreamingMode(0)
        try {
            conn.outputStream.use { out ->
                for ((k, v) in fields) {
                    out.write(("--$boundary\r\n").toByteArray())
                    out.write(("Content-Disposition: form-data; name=\"$k\"\r\n\r\n").toByteArray())
                    out.write(v.toByteArray(Charsets.UTF_8))
                    out.write("\r\n".toByteArray())
                }
                out.write(("--$boundary\r\n").toByteArray())
                out.write(
                    ("Content-Disposition: form-data; name=\"$fileField\"; filename=\"$fileName\"\r\n").toByteArray()
                )
                out.write(("Content-Type: $mimeType\r\n\r\n").toByteArray())
                out.write(fileBytes)
                out.write("\r\n".toByteArray())
                out.write(("--$boundary--\r\n").toByteArray())
                out.flush()
            }
        } catch (e: IOException) {
            ALog.e("Http", "multipart upload failed", e)
            return Response(-1, e.message ?: "upload failed")
        }
        return read(conn)
    }

    private fun open(url: String, method: String, headers: Map<String, String>): HttpURLConnection {
        val conn = (URL(url).openConnection() as HttpURLConnection)
        conn.requestMethod = method
        conn.connectTimeout = CONNECT_TIMEOUT
        conn.readTimeout = READ_TIMEOUT
        conn.instanceFollowRedirects = true
        conn.setRequestProperty("User-Agent", "AJMovieAI/1.0 (Android)")
        conn.setRequestProperty("Accept", "application/json, text/plain, */*")
        headers.forEach { (k, v) -> conn.setRequestProperty(k, v) }
        return conn
    }

    private fun read(conn: HttpURLConnection): Response {
        return try {
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val body = if (stream == null) "" else BufferedInputStream(stream).use { input ->
                val out = ByteArrayOutputStream()
                val buf = ByteArray(8192)
                while (true) {
                    val n = input.read(buf)
                    if (n <= 0) break
                    out.write(buf, 0, n)
                }
                out.toByteArray().toString(Charsets.UTF_8)
            }
            Response(code, body)
        } catch (e: Exception) {
            ALog.w("Http", "request failed: ${e.message}")
            Response(-1, e.message ?: "network error")
        } finally {
            conn.disconnect()
        }
    }

    fun writeAll(stream: OutputStream, bytes: ByteArray) {
        stream.write(bytes)
        stream.flush()
    }
}
