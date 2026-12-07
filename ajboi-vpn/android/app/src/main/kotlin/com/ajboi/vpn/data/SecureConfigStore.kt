package com.ajboi.vpn.data

import android.content.Context
import android.util.Log
import androidx.security.crypto.EncryptedFile
import androidx.security.crypto.MasterKey
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.io.File

/**
 * A WireGuard profile as handed to the tunnel library.
 *
 * [privateKeyBase64] is the only secret in the model. It is never written to logs, never
 * placed in a notification, never included in an intent extra, and never sent anywhere
 * except into the in-process userspace WireGuard configuration string.
 */
@Serializable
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

    override fun toString(): String =
        "WireGuardProfile(serverId=$serverId, endpoint=$endpoint, address=$interfaceAddress, " +
            "issuedAt=$issuedAtEpochSeconds, expiresAt=$expiresAtEpochSeconds)"
}

/**
 * Encrypted-on-disk storage for WireGuard profiles.
 *
 * Two layers:
 *  1. Android Keystore-backed AES key ("ajboi_peer_key") used to seal the serialized profile.
 *  2. Jetpack Security [EncryptedFile] (AES-256-GCM, keystore master key) as the container.
 *
 * If the Keystore key is invalidated (device lock reset, backup restore) the stored profile is
 * discarded and the app re-registers a fresh peer — the old one is revoked server-side.
 */
class SecureConfigStore(context: Context) {

    private val appContext = context.applicationContext
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val file = File(appContext.noBackupFilesDir, "ajboi_profile.enc")

    private val masterKey: MasterKey by lazy {
        MasterKey.Builder(appContext, MasterKey.DEFAULT_MASTER_KEY_ALIAS)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
    }

    fun save(profile: WireGuardProfile) {
        val plain = json.encodeToString(WireGuardProfile.serializer(), profile).toByteArray()
        val sealed = DeviceKeyBox.seal(plain)
        val encrypted = EncryptedFile.Builder(
            appContext,
            file,
            masterKey,
            EncryptedFile.FileEncryptionScheme.AES256_GCM_HKDF_4KB,
        ).build()
        file.delete()
        encrypted.openFileOutput().use { it.write(sealed) }
        plain.fill(0)
        sealed.fill(0)
    }

    fun load(): WireGuardProfile? {
        if (!file.exists()) return null
        return try {
            val encrypted = EncryptedFile.Builder(
                appContext,
                file,
                masterKey,
                EncryptedFile.FileEncryptionScheme.AES256_GCM_HKDF_4KB,
            ).build()
            val sealed = encrypted.openFileInput().use { it.readBytes() }
            val plain = DeviceKeyBox.open(sealed)
            json.decodeFromString(WireGuardProfile.serializer(), String(plain)).also {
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
    }
}
