package com.ajboi.vpn.data

import android.content.Context
import android.util.Log
import java.io.File

/**
 * A WireGuard profile as handed to the tunnel library.
 *
 * [privateKeyBase64] is the only secret in the model. It is never written to logs, never
 * placed in a notification, never included in an intent extra, and never sent anywhere
 * except into the in-process userspace WireGuard configuration string.
 */
data class WireGuardProfile(
    val serverId: String,
    val interfaceAddress: String,       // e.g. 10.66.0.2/32
    val interfaceAddressV6: String? = null, // e.g. fd00:66:66::2/128 (optional)
    val privateKeyBase64: String,
    val peerPublicKeyBase64: String,
    val presharedKeyBase64: String? = null,
    val endpoint: String,               // host:port
    val allowedIps: List<String>,       // e.g. ["0.0.0.0/0", "::/0"]
    val dnsServers: List<String>,       // e.g. ["10.66.0.1"]
    val mtu: Int = 1380,
    val persistentKeepalive: Int? = 25,
    val issuedAtEpochSeconds: Long = 0,
    val expiresAtEpochSeconds: Long = 0,
) {
    /**
     * Render the wg-quick configuration consumed by com.wireguard.android:tunnel.
     * Kept in one place so unit tests can assert exactly what reaches the tunnel.
     */
    fun toWgQuickConfig(): String = buildString {
        appendLine("[Interface]")
        appendLine("PrivateKey = $privateKeyBase64")
        appendLine("Address = $interfaceAddress")
        interfaceAddressV6?.let { appendLine("Address = $it") }
        appendLine("DNS = ${dnsServers.joinToString(", ")}")
        appendLine("MTU = $mtu")
        appendLine()
        appendLine("[Peer]")
        appendLine("PublicKey = $peerPublicKeyBase64")
        presharedKeyBase64?.let { appendLine("PresharedKey = $it") }
        appendLine("AllowedIPs = ${allowedIps.joinToString(", ")}")
        appendLine("Endpoint = $endpoint")
        persistentKeepalive?.let { appendLine("PersistentKeepalive = $it") }
    }

    /** True when the backend issued an expiry and it has already passed. */
    fun isExpired(nowEpochSeconds: Long = System.currentTimeMillis() / 1000): Boolean =
        expiresAtEpochSeconds > 0 && nowEpochSeconds >= expiresAtEpochSeconds

    /**
     * Encode to a stable, versioned text form for encrypted-at-rest storage.
     * Line-oriented so the format is readable in a post-mortem without tooling, and versioned
     * so a future field addition can migrate instead of failing closed.
     */
    fun encode(): String = buildString {
        appendLine("v=1")
        appendLine("serverId=$serverId")
        appendLine("interfaceAddress=$interfaceAddress")
        appendLine("interfaceAddressV6=${interfaceAddressV6.orEmpty()}")
        appendLine("privateKey=$privateKeyBase64")
        appendLine("peerPublicKey=$peerPublicKeyBase64")
        appendLine("presharedKey=${presharedKeyBase64.orEmpty()}")
        appendLine("endpoint=$endpoint")
        appendLine("allowedIps=${allowedIps.joinToString(",")}")
        appendLine("dnsServers=${dnsServers.joinToString(",")}")
        appendLine("mtu=$mtu")
        appendLine("persistentKeepalive=${persistentKeepalive?.toString().orEmpty()}")
        appendLine("issuedAt=$issuedAtEpochSeconds")
        appendLine("expiresAt=$expiresAtEpochSeconds")
    }

    companion object {
        const val FORMAT_VERSION = "1"

        /**
         * Parse the versioned at-rest form produced by [encode]. Anything unexpected throws:
         * a profile that cannot be fully understood must never be handed to the tunnel.
         */
        fun decode(text: String): WireGuardProfile {
            val fields = text.lineSequence()
                .filter { it.isNotBlank() }
                .mapNotNull { line ->
                    val at = line.indexOf('=')
                    if (at <= 0) null else line.substring(0, at) to line.substring(at + 1)
                }
                .toMap()
            require(fields["v"] == FORMAT_VERSION) { "unsupported profile format" }
            fun required(key: String): String =
                fields[key]?.takeIf { it.isNotEmpty() } ?: throw IllegalArgumentException("missing $key")
            return WireGuardProfile(
                serverId = required("serverId"),
                interfaceAddress = required("interfaceAddress"),
                interfaceAddressV6 = fields["interfaceAddressV6"]?.takeIf { it.isNotEmpty() },
                privateKeyBase64 = required("privateKey"),
                peerPublicKeyBase64 = required("peerPublicKey"),
                presharedKeyBase64 = fields["presharedKey"]?.takeIf { it.isNotEmpty() },
                endpoint = required("endpoint"),
                allowedIps = required("allowedIps").split(',').filter { it.isNotBlank() },
                dnsServers = required("dnsServers").split(',').filter { it.isNotBlank() },
                mtu = fields["mtu"]?.toIntOrNull() ?: 1380,
                persistentKeepalive = fields["persistentKeepalive"]?.toIntOrNull(),
                issuedAtEpochSeconds = fields["issuedAt"]?.toLongOrNull() ?: 0L,
                expiresAtEpochSeconds = fields["expiresAt"]?.toLongOrNull() ?: 0L,
            )
        }
    }

    override fun toString(): String =
        "WireGuardProfile(serverId=$serverId, endpoint=$endpoint, address=$interfaceAddress, " +
            "issuedAt=$issuedAtEpochSeconds, expiresAt=$expiresAtEpochSeconds)"
}

/**
 * Encrypted-on-disk storage for WireGuard profiles.
 *
 * One layer, and it is the strongest one Android offers to a normal app: the profile is sealed
 * with AES-256-GCM under a non-exportable [DeviceKeyBox] key that lives in the TEE/StrongBox.
 * Root or a physical extraction yields ciphertext only, and nothing outside this process can ask
 * the Keystore to decrypt it.
 *
 * Wrapping that in Jetpack Security's EncryptedFile would add a second keystore key that protects
 * a blob already protected by the first — more key material, more ways to fail closed, no added
 * confidentiality. The file is written to `noBackupFilesDir` so a backup restore cannot replay an
 * old profile into a new keystore either.
 *
 * If the Keystore key is invalidated (device lock reset, backup restore) the stored profile is
 * discarded and the app re-registers a fresh peer — the old one is revoked server-side.
 */
class SecureConfigStore(context: Context) {

    private val appContext = context.applicationContext
    private val file = File(appContext.noBackupFilesDir, PROFILE_FILE)

    fun save(profile: WireGuardProfile) {
        val plain = profile.encode().toByteArray(Charsets.UTF_8)
        val sealed = DeviceKeyBox.seal(plain)
        // Write beside the target and rename, so a crash mid-write cannot leave a half profile.
        val staging = File(appContext.noBackupFilesDir, "$PROFILE_FILE.tmp")
        try {
            clear()
            staging.writeBytes(sealed)
            check(staging.renameTo(file)) { "could not commit profile" }
        } finally {
            if (staging.exists()) staging.delete()
            plain.fill(0)
            sealed.fill(0)
        }
    }

    fun load(): WireGuardProfile? {
        if (!file.exists()) return null
        return try {
            val sealed = file.readBytes()
            val plain = DeviceKeyBox.open(sealed)
            try {
                WireGuardProfile.decode(String(plain, Charsets.UTF_8))
            } finally {
                plain.fill(0)
                sealed.fill(0)
            }
        } catch (t: Throwable) {
            // Never log the exception message verbatim: it can contain ciphertext bytes.
            Log.w(TAG, "Stored profile unreadable (${t.javaClass.simpleName}); discarding")
            clear()
            null
        }
    }

    fun clear() {
        runCatching { file.delete() }
    }

    private companion object {
        const val TAG = "AjboiSecureStore"
        const val PROFILE_FILE = "ajboi_profile.enc"
    }
}
