package com.aj.whatsappextractor.domain.util

import com.aj.whatsappextractor.domain.model.DeviceContact
import com.aj.whatsappextractor.domain.model.PhoneEntry
import com.aj.whatsappextractor.domain.model.WhatsAppKind
import org.junit.Assert.assertEquals
import org.junit.Test

class ClassifierTest {

    private val alice = DeviceContact(
        1, "Alice", listOf(
            PhoneEntry("+1 415 555 2671", "+14155552671"),
            PhoneEntry("415-555-0000", "+14155550000")
        )
    )
    private val bob = DeviceContact(
        2, "Bob", listOf(
            PhoneEntry("+1 555 000 9999", "+15550009999")
        )
    )
    private val confirmed = setOf("+14155552671")
    private val kindMap = mapOf("+14155552671" to WhatsAppKind.PERSONAL)

    @Test
    fun `only WhatsApp-linked numbers are classified confirmed`() {
        val result = Classifier.confirmed(listOf(alice, bob), confirmed, kindMap)
        assertEquals(1, result.size)
        assertEquals("Alice", result[0].displayName)
        assertEquals("+14155552671", result[0].normalizedPhone)
    }

    @Test
    fun `contacts without a confirmed number are unverified`() {
        val result = Classifier.unverified(listOf(alice, bob), confirmed)
        assertEquals(1, result.size)
        assertEquals("Bob", result[0].displayName)
        assertEquals("+15550009999", result[0].normalizedPhone)
    }
}
