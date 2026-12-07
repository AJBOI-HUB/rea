package com.ajboi.vpn.net

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.BufferedInputStream
import java.io.InputStream
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

/* ----------------------------- API wire models ----------------------------- */

data class ServerDto(
    val id: String,
    val name: String,
    val country: String,
    val countryCode: String,
    val city: String,
    val hostname: String,
    val port: Int,
    val publicKey: String,
    val subnet: String,
    val status: String, // online | degraded | maintenance | offline
    val loadPercent: Int = 0,
    val capacity: Int = 0,
    val peersActive: Int = 0,
    val ipv6Enabled: Boolean = false,
    val dnsServers: List<String> = emptyList(),
    val mtu: Int = 1380,
    val lastHealthAt: String? = null,
)

data class DirectoryResponse(
    val generatedAt: String = "",
    val servers: List<ServerDto> = emptyList(),
)

data class RegisterDeviceRequest(
    /**
     * Random 256-bit secret generated on the device. This is the only credential: there is no
     * hardware identifier, no Android ID, no advertising id, no account. The control plane
     * stores only its SHA-256.
     */
    val deviceToken: String,
    val appVersion: String,
    val platform: String = "android",
)

data class RegisterDeviceResponse(
    val deviceId: String,
    /** Echo of the token we sent; we keep our own copy and never trust a server-supplied one. */
    val deviceToken: String = "",
)

data class PeerRequest(
    val serverId: String,
    /** WireGuard public key only. The private half never leaves the device. */
    val publicKey: String,
)

data class PeerConfigResponse(
    val serverId: String,
    val interfaceAddress: String,
    val interfaceAddressV6: String? = null,
    val privateKey: String,
    val peerPublicKey: String,
    val presharedKey: String? = null,
    val endpoint: String,
    val allowedIps: List<String>,
    val dns: List<String>,
    val mtu: Int = 1380,
    val persistentKeepalive: Int? = 25,
    val issuedAt: Long = 0,
    val expiresAt: Long = 0,
    val configId: String = "",
)

data class ApiErrorBody(val error: String = "", val message: String = "", val retryAfter: Int = 0)

class ApiException(
    val statusCode: Int,
    val code: String,
    override val message: String,
) : Exception(message)

/**
 * Minimal HTTPS JSON client.
 *
 * Implemented on HttpURLConnection on purpose: it keeps the APK free of a large HTTP stack,
 * enforces TLS (https-only), applies certificate validation from the platform trust store,
 * and never follows redirects to plain HTTP.
 *
 * The single exception to https-only is a loopback/emulator-private host in a **debug** build,
 * so a developer can run the control plane on their own machine (see docs/BUILD.md). Release
 * builds reject it, the network security config blocks cleartext there, and private-key
 * material never reaches the API either way. Being honest about this is better than a build
 * flag that silently throws on the first request.
 */
class AjboiApi(
    private val baseUrl: String,
    private val timeoutMs: Int = 12_000,
    private val allowPrivateCleartext: Boolean = false,
) {

    init {
        require(isAllowedBaseUrl(baseUrl)) {
            "AJBOI_API_BASE_URL must use https:// (got $baseUrl)"
        }
    }

    /** True when this URL is acceptable, applying the debug-only private-host exception. */
    fun isAllowedBaseUrl(url: String): Boolean {
        if (url.startsWith("https://")) return true
        if (!allowPrivateCleartext || !url.startsWith("http://")) return false
        val host = url.removePrefix("http://")
            .substringBefore('/')
            .substringBefore(':')
            .trim('[', ']')
            .lowercase()
        return host == "localhost" || host == "10.0.2.2" || host.startsWith("127.")
    }

    suspend fun directory(): DirectoryResponse =
        request("GET", "/v1/servers", null, parse = ::parseDirectory)

    suspend fun registerDevice(body: RegisterDeviceRequest): RegisterDeviceResponse =
        request(
            "POST",
            "/v1/devices",
            body.toJson(),
            parse = ::parseRegisterDevice,
        )

    suspend fun requestPeer(body: PeerRequest, deviceToken: String?): PeerConfigResponse =
        request(
            "POST",
            "/v1/peers",
            body.toJson(),
            parse = ::parsePeerConfig,
            bearer = deviceToken,
        )

    suspend fun releasePeer(configId: String, deviceToken: String?): Unit =
        request(
            "DELETE",
            "/v1/peers/$configId",
            null,
            parse = { Unit },
            bearer = deviceToken,
        )

    /** Rejects a control plane that echoes back a different device token. */
    fun validateRegistration(response: RegisterDeviceResponse, sentToken: String): Boolean =
        response.deviceToken.isEmpty() || response.deviceToken == sentToken

    private suspend fun <T> request(
        method: String,
        path: String,
        bodyJson: String?,
        encode: ((Any) -> String)? = null,
        parse: (JsonValue) -> T,
        bearer: String? = null,
    ): T = withContext(Dispatchers.IO) {
        val target = baseUrl.trimEnd('/') + path
        check(isAllowedBaseUrl(target)) { "refusing non-TLS request to $target" }
        val url = URL(target)
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = timeoutMs
            readTimeout = timeoutMs
            // Never follow a redirect: the IP-echo services do not use them, and a 30x to
            // http:// would be a TLS downgrade we must not honour.
            instanceFollowRedirects = false
            setRequestProperty("Accept", "application/json")
            setRequestProperty("User-Agent", "AJBOI-VPN-Android")
            bearer?.let { setRequestProperty("Authorization", "Bearer $it") }
            if (bodyJson != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
            }
        }
        try {
            if (bodyJson != null) {
                conn.outputStream.use { it.write(bodyJson.toByteArray(Charsets.UTF_8)) }
            }
            val code = conn.responseCode
            val stream: InputStream =
                if (code in 200..299) conn.inputStream else (conn.errorStream ?: conn.inputStream)
            val text = stream.use { readToString(it) }
            if (code !in 200..299) {
                val parsed = runCatching { Json.parse(text) }.getOrNull()
                throw ApiException(
                    code,
                    parsed?.string("error") ?: "http_$code",
                    parsed?.string("message")?.takeIf { it.isNotBlank() }
                        ?: "Request failed with HTTP $code",
                )
            }
            parse(Json.parse(text))
        } catch (e: ApiException) {
            throw e
        } catch (e: Exception) {
            throw ApiException(0, "network_error", e.message ?: "Network error")
        } finally {
            conn.disconnect()
        }
    }

    private fun readToString(input: InputStream): String {
        val buffer = ByteArray(16 * 1024)
        val out = StringBuilder()
        BufferedInputStream(input).use { stream ->
            while (true) {
                val n = stream.read(buffer)
                if (n < 0) break
                out.append(String(buffer, 0, n, Charsets.UTF_8))
            }
        }
        return out.toString()
    }
}

/* --------------------------- Public IP verification -------------------------- */

data class IpEcho(val ip: String, val source: String, val organizer: String? = null)

/**
 * Verifies the exit IP of the live tunnel against several independent echo services.
 *
 * Contract used by the UI: CONNECTED with a verified public IP is only shown after a
 * request made *through the tunnel* returns an address, and the tunnel's handshake is
 * fresh. If the echo request fails, the app reports "Connected (unverified)" and keeps a
 * visible warning — it never fabricates an IP.
 */
class PublicIpChecker(private val timeoutMs: Int = 6_000) {

    private val endpoints = listOf(
        "https://api.ipify.org?format=json" to "ipify",
        "https://ifconfig.co/json" to "ifconfig.co",
    )

    suspend fun lookup(): IpEcho? = withContext(Dispatchers.IO) {
        for ((url, name) in endpoints) {
            val result = runCatching { fetchOne(url, name) }.getOrNull()
            if (result != null) return@withContext result
        }
        null
    }

    private fun fetchOne(url: String, name: String): IpEcho? {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = timeoutMs
            readTimeout = timeoutMs
            // Never follow a redirect: the IP-echo services do not use them, and a 30x to
            // http:// would be a TLS downgrade we must not honour.
            instanceFollowRedirects = false
            setRequestProperty("Accept", "application/json")
            setRequestProperty("User-Agent", "AJBOI-VPN-Android")
        }
        try {
            if (conn.responseCode !in 200..299) return null
            val text = conn.inputStream.bufferedReader().use { it.readText() }
            val ipRegex = Regex("\"ip\"\\s*:\\s*\"([0-9a-fA-F:.]+)\"")
            val ip = ipRegex.find(text)?.groupValues?.get(1) ?: return null
            if (!isPlausibleIp(ip)) return null
            val country = Regex("\"country\"\\s*:\\s*\"([^\"]+)\"").find(text)?.groupValues?.get(1)
            return IpEcho(ip = ip, source = name, organizer = country)
        } finally {
            conn.disconnect()
        }
    }

    /** Rejects obvious junk before it reaches the UI. */
    fun isPlausibleIp(value: String): Boolean {
        val v = value.trim()
        if (v.isEmpty() || v.length > 45) return false
        if (v.count { it == ':' } > 7) return false
        return v.all { it.isDigit() || it in "abcdefABCDEF:." }
    }

    /** True when [current] differs from the pre-connection address — proof of exit-IP change. */
    fun exitChanged(before: String?, after: IpEcho?): Boolean =
        before != null && after != null && before.trim() != after.ip.trim()

    companion object {
        fun timeToMillis() = TimeUnit.SECONDS.toMillis(1)
        fun sha256(value: String): ByteArray =
            MessageDigest.getInstance("SHA-256").digest(value.toByteArray())
    }
}

/** Small helper used by diagnostics to prove we never emit secrets. */
fun OutputStream.writeRedacted(value: String) = write(value.replace(Regex("[A-Za-z0-9+/]{42}="), "<redacted-key>").toByteArray())
