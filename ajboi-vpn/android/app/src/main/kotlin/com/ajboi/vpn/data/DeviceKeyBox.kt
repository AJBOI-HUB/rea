package com.ajboi.vpn.data

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * AES-256-GCM sealing backed by a non-exportable Android Keystore key.
 *
 * The key is generated once and then reused for every seal/open. That matters: a newly generated
 * AES-GCM key is not guaranteed to have a random IV, and the framework only auto-generates an IV
 * for a *reused* key under `setRandomizedEncryptionRequired`. Rotating the key on each seal would
 * therefore risk IV reuse, so the alias is created lazily and kept.
 *
 * Layout of a sealed blob: [1-byte IV length][IV][ciphertext+tag].
 * The key never leaves the TEE/StrongBox; deleting it (factory reset, lock-screen reset)
 * makes every blob unreadable, which is exactly what we want for peer credentials.
 */
object DeviceKeyBox {
    private const val KEYSTORE = "AndroidKeyStore"
    private const val ALIAS = "ajboi_local_seal_v1"
    private const val TRANSFORMATION = "AES/GCM/NoPadding"
    private const val TAG_BITS = 128

    fun seal(plain: ByteArray): ByteArray {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, key())
        val iv = cipher.iv
        val body = cipher.doFinal(plain)
        val out = ByteArray(1 + iv.size + body.size)
        out[0] = iv.size.toByte()
        iv.copyInto(out, 1)
        body.copyInto(out, 1 + iv.size)
        return out
    }

    fun open(sealed: ByteArray): ByteArray {
        require(sealed.size > 13) { "malformed sealed payload" }
        val ivLen = sealed[0].toInt()
        require(ivLen in 12..16) { "unexpected IV length" }
        val iv = sealed.copyOfRange(1, 1 + ivLen)
        val body = sealed.copyOfRange(1 + ivLen, sealed.size)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(TAG_BITS, iv))
        return cipher.doFinal(body)
    }

    @Synchronized
    private fun key(): SecretKey {
        val ks = KeyStore.getInstance(KEYSTORE).apply { load(null) }
        (ks.getEntry(ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE)
        // KeyGenerator.init takes an AlgorithmParameterSpec on Android. KeyGenParameterSpec is
        // one, but it is declared inside the framework as a nested interface implemented by an
        // opaque builder result, so the upcast has to be explicit at the call site.
        val builder = KeyGenParameterSpec.Builder(
            ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
        val spec: java.security.spec.AlgorithmParameterSpec = builder.build()
        generator.init(spec)
        return generator.generateKey()
    }
}
