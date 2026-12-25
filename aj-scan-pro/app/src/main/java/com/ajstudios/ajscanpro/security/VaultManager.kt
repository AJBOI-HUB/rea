package com.ajstudios.ajscanpro.security

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.io.DataInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.CipherInputStream
import javax.crypto.CipherOutputStream
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Local vault encryption. Files use an AES-256-GCM key kept in Android Keystore; a salted,
 * deliberately expensive PBKDF2 verifier gates the in-app vault UI. PINs are not stored.
 */
class VaultManager(context: Context) {
    private val preferences = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    val hasPin: Boolean
        get() = preferences.contains(KEY_SALT) && preferences.contains(KEY_HASH)

    fun setPin(pin: String) {
        require(pin.length in 6..12 && pin.all(Char::isDigit)) { "Use a 6–12 digit PIN." }
        val salt = PinHasher.newSalt()
        val hash = derivePin(pin, salt)
        getOrCreateKey()
        check(
            preferences.edit()
                .putString(KEY_SALT, Base64.encodeToString(salt, Base64.NO_WRAP))
                .putString(KEY_HASH, Base64.encodeToString(hash, Base64.NO_WRAP))
                .commit(),
        ) { "The vault PIN could not be saved." }
    }

    fun verifyPin(pin: String): Boolean {
        val salt = preferences.getString(KEY_SALT, null)?.let { Base64.decode(it, Base64.NO_WRAP) } ?: return false
        val expected = preferences.getString(KEY_HASH, null)?.let { Base64.decode(it, Base64.NO_WRAP) } ?: return false
        val actual = derivePin(pin, salt)
        return PinHasher.matches(expected, actual)
    }

    fun encryptMetadata(value: String): String {
        val cipher = Cipher.getInstance(TRANSFORMATION).apply { init(Cipher.ENCRYPT_MODE, getOrCreateKey()) }
        val encrypted = cipher.doFinal(value.toByteArray(Charsets.UTF_8))
        val encoded = byteArrayOf(cipher.iv.size.toByte()) + cipher.iv + encrypted
        return Base64.encodeToString(encoded, Base64.NO_WRAP)
    }

    fun decryptMetadata(encoded: String): String {
        val payload = Base64.decode(encoded, Base64.NO_WRAP)
        require(payload.isNotEmpty()) { "Vault metadata is unavailable." }
        val ivSize = payload[0].toInt() and 0xFF
        require(ivSize in 12..16 && payload.size > 1 + ivSize) { "Vault metadata is invalid." }
        val iv = payload.copyOfRange(1, 1 + ivSize)
        val cipher = Cipher.getInstance(TRANSFORMATION).apply {
            init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(128, iv))
        }
        return String(cipher.doFinal(payload, 1 + ivSize, payload.size - 1 - ivSize), Charsets.UTF_8)
    }

    fun encrypt(source: File, destination: File) {
        require(source.isFile) { "The source document is unavailable." }
        destination.parentFile?.mkdirs()
        val cipher = Cipher.getInstance(TRANSFORMATION).apply {
            init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        }
        try {
            FileOutputStream(destination).use { rawOutput ->
                rawOutput.write(MAGIC)
                rawOutput.write(cipher.iv.size)
                rawOutput.write(cipher.iv)
                CipherOutputStream(rawOutput, cipher).use { encryptedOutput ->
                    FileInputStream(source).use { input -> input.copyTo(encryptedOutput) }
                }
            }
        } catch (failure: Throwable) {
            destination.delete()
            throw failure
        }
    }

    fun decrypt(source: File, destination: File) {
        require(source.isFile) { "The encrypted vault item is unavailable." }
        destination.parentFile?.mkdirs()
        try {
            FileInputStream(source).use { rawInput ->
                val header = DataInputStream(rawInput)
                val magic = ByteArray(MAGIC.size)
                header.readFully(magic)
                require(magic.contentEquals(MAGIC)) { "This vault item has an invalid header." }
                val ivSize = header.readUnsignedByte()
                require(ivSize in 12..16) { "This vault item has an invalid encryption header." }
                val iv = ByteArray(ivSize)
                header.readFully(iv)
                val cipher = Cipher.getInstance(TRANSFORMATION).apply {
                    init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(128, iv))
                }
                CipherInputStream(rawInput, cipher).use { encryptedInput ->
                    FileOutputStream(destination).use { output -> encryptedInput.copyTo(output) }
                }
            }
        } catch (failure: Throwable) {
            destination.delete()
            throw failure
        }
    }

    fun resetKeyAndPin() {
        check(preferences.edit().clear().commit()) { "Vault PIN settings could not be cleared." }
        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
        if (keyStore.containsAlias(KEY_ALIAS)) keyStore.deleteEntry(KEY_ALIAS)
    }

    private fun derivePin(pin: String, salt: ByteArray): ByteArray {
        val chars = pin.toCharArray()
        return try {
            PinHasher.derive(chars, salt)
        } finally {
            chars.fill('\u0000')
        }
    }

    private fun getOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
        (keyStore.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER).run {
            init(
                KeyGenParameterSpec.Builder(
                    KEY_ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
                )
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setRandomizedEncryptionRequired(true)
                    .setKeySize(256)
                    .build(),
            )
            generateKey()
        }
    }

    private companion object {
        const val PREFS_NAME = "aj_scan_vault_settings"
        const val KEY_SALT = "pin_salt_v1"
        const val KEY_HASH = "pin_hash_v1"
        const val KEY_ALIAS = "aj_scan_pro_vault_aes_v1"
        const val KEYSTORE_PROVIDER = "AndroidKeyStore"
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        val MAGIC = byteArrayOf('A'.code.toByte(), 'J'.code.toByte(), 'V'.code.toByte(), '1'.code.toByte())
    }
}
