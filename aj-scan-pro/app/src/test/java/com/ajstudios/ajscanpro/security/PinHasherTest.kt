package com.ajstudios.ajscanpro.security

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PinHasherTest {
    @Test
    fun pinVerifierMatchesOnlyTheSamePinAndSalt() {
        val salt = ByteArray(PinHasher.SALT_BYTES) { (it * 7).toByte() }
        val expected = PinHasher.derive("493821".toCharArray(), salt, iterations = 10_000)

        assertTrue(PinHasher.matches(expected, PinHasher.derive("493821".toCharArray(), salt, iterations = 10_000)))
        assertFalse(PinHasher.matches(expected, PinHasher.derive("493820".toCharArray(), salt, iterations = 10_000)))
        assertFalse(PinHasher.matches(expected, PinHasher.derive("493821".toCharArray(), ByteArray(PinHasher.SALT_BYTES) { 4 }, iterations = 10_000)))
    }

    @Test
    fun newSaltReturnsIndependentRandomValues() {
        val first = PinHasher.newSalt()
        val second = PinHasher.newSalt()

        assertTrue(first.size == PinHasher.SALT_BYTES)
        assertFalse(first.contentEquals(second))
    }
}
