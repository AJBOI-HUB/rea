package com.ajboi.vpn.data

import android.content.Context
import android.util.Log
import java.io.File
import java.security.SecureRandom

/**
 * Anonymous device identity used to authenticate peer requests to the control plane.
 *
 * The device id is a random 128-bit value; the token is a 256-bit random bearer secret.
 * Neither is derived from hardware identifiers, the Android ID, an advertising id or any
 * user account — AJBOI VPN has no accounts, and installing the app twice yields two
 * unrelated devices. Both values are sealed with [DeviceKeyBox] and unreadable off-device.
 */
data class DeviceIdentity(val deviceId: String, val token: String)

class DeviceIdentityStore(context: Context) {

    private val appContext = context.applicationContext
    private val file = File(appContext.noBackupFilesDir, "ajboi_device.enc")

    fun current(): DeviceIdentity? = read()

    /** Create an identity on first use. */
    fun ensure(): DeviceIdentity = read() ?: create()

    fun create(): DeviceIdentity {
        val random = SecureRandom()
        val idBytes = ByteArray(16).also { random.nextBytes(it) }
        val tokenBytes = ByteArray(32).also { random.nextBytes(it) }
        val identity = DeviceIdentity(hex(idBytes), hex(tokenBytes))
        write(identity)
        return identity
    }

    fun rotate(): DeviceIdentity = create()

    fun clear() {
        runCatching { file.delete() }
    }

    private fun read(): DeviceIdentity? {
        if (!file.exists()) return null
        return try {
            val sealed = file.readBytes()
            val plain = DeviceKeyBox.open(sealed)
            try {
                decode(String(plain, Charsets.UTF_8))
            } finally {
                plain.fill(0)
                sealed.fill(0)
            }
        } catch (t: Throwable) {
            Log.w(TAG, "device identity unreadable (${t.javaClass.simpleName}); regenerating")
            clear()
            null
        }
    }

    private fun write(identity: DeviceIdentity) {
        val plain = identity.encode().toByteArray(Charsets.UTF_8)
        val sealed = DeviceKeyBox.seal(plain)
        file.writeBytes(sealed)
        plain.fill(0)
        sealed.fill(0)
    }

    private fun DeviceIdentity.encode(): String = "v=1\ndeviceId=$deviceId\ntoken=$token\n"

    private fun decode(text: String): DeviceIdentity {
        val fields = text.lineSequence()
            .filter { it.isNotBlank() }
            .mapNotNull { line ->
                val at = line.indexOf('=')
                if (at <= 0) null else line.substring(0, at) to line.substring(at + 1)
            }
            .toMap()
        require(fields["v"] == "1") { "unsupported identity format" }
        val id = fields["deviceId"]?.takeIf { it.length == 32 } ?: error("missing deviceId")
        val token = fields["token"]?.takeIf { it.length == 64 } ?: error("missing token")
        return DeviceIdentity(id, token)
    }

    private fun hex(bytes: ByteArray): String =
        bytes.joinToString("") { "%02x".format(it) }

    private companion object {
        const val TAG = "AjboiDeviceId"
    }
}
