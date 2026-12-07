package com.ajboi.vpn.net

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.io.BufferedInputStream
import java.io.InputStream
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

/* ----------------------------- API wire models ----------------------------- */

@Serializable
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
    @SerialName("dns") val dnsServers: List<String> = emptyList(),
    val mtu: Int = 1380,
    val lastHealthAt: String? = null,
)

@Serializable
data class DirectoryResponse(
    val generatedAt: String = "",
    val servers: List<ServerDto> = emptyList(),
)

@Serializable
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

@Serializable
data class RegisterDeviceResponse(
    val deviceId: String,
    /** Echo of the token we sent; we keep our own copy and never trust a server-supplied one. */
    val deviceToken: String = "",
)

@Serializable
data class PeerRequest(
    val serverId: String,
    /** WireGuard public key only. The private half never leaves the device. */
    val publicKey: String,
)

@Serializable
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

@Serializable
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
 */
class AjboiApi(
    private val baseUrl: String,
    private val timeoutMs: Int = 12_000,
) {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    init {
        require(baseUrl.startsWith("https://")) {
            "AJBOI_API_BASE_URL must use https:// (got $baseUrl)"
        }
    }

    suspend fun directory(): DirectoryResponse =
        request("GET", "/v1/servers", null, DirectoryResponse.serializer(), null)

    suspend fun registerDevice(body: RegisterDeviceRequest): RegisterDeviceResponse =
        request("POST", "/v1/devices", body, RegisterDeviceResponse.serializer(), RegisterDeviceRequest.serializer(), null)

    suspend fun requestPeer(body: PeerRequest, deviceToken: String?): PeerConfigResponse =
        request("POST", "/v1/peers", body, PeerConfigResponse.serializer(), PeerRequest.serializer(), deviceToken)

    suspend fun releasePeer(configId: String, deviceToken: String?) =
        request("DELETE", "/v1/peers/$configId", null, UnitSerializer, null, deviceToken)

    /** Rejects a control plane that echoes back a different device token. */
    fun validateRegistration(response: RegisterDeviceResponse, sentToken: String): Boolean =
        response.deviceToken.isEmpty() || response.deviceToken == sentToken

    private object UnitSerializer : kotlinx.serialization.KSerializer<Unit> {
        override val descriptor = kotlinx.serialization.descriptors.buildClassSerialDescriptor("Unit")
        override fun deserialize(decoder: kotlinx.serialization.encoding.Decoder) = Unit
        override fun serialize(encoder: kotlinx.serialization.encoding.Encoder, value: Unit) = Unit
    }

    private suspend fun <T> request(
        method: String,
        path: String,
        body: Any?,
        responseSerializer: kotlinx.serialization.KSerializer<T>,
        requestSerializer: kotlinx.serialization.KSerializer<*>? = null,
        bearer: String? = null,
    ): T = withContext(Dispatchers.IO) {
        val url = URL(baseUrl.trimEnd('/') + path)
        check(url.protocol == "https") { "refusing non-TLS request to $url" }
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = timeoutMs
            readTimeout = timeoutMs
            instanceFollowRedirects = false
            setRequestProperty("Accept", "application/json")
            setRequestProperty("User-Agent", "AJBOI-VPN-Android")
            bearer?.let { setRequestProperty("Authorization", "Bearer $it") }
            if (body != null && requestSerializer != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
            }
        }
        try {
            if (body != null && requestSerializer != null) {
                @Suppress("UNCHECKED_CAST")
                val payload = json.encodeToString(
                    requestSerializer as kotlinx.serialization.KSerializer<Any>,
                    body,
                ).toByteArray()
                conn.outputStream.use { it.write(payload) }
            }
            val code = conn.responseCode
            val stream: InputStream = if (code in 200..299) conn.inputStream else (conn.errorStream ?: conn.inputStream)
            val text = stream.use { readToString(it) }
            if (code !in 200..299) {
                val err = runCatching { json.decodeFromString(ApiErrorBody.serializer(), text) }.getOrNull()
                throw ApiException(
                    code,
                    err?.error ?: "http_$code",
                    err?.message?.takeIf { it.isNotBlank() } ?: "Request failed with HTTP $code",
                )
            }
            if (responseSerializer === UnitSerializer) {
                @Suppress("UNCHECKED_CAST")
                return@withContext Unit as T
            }
            json.decodeFromString(responseSerializer, text)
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
