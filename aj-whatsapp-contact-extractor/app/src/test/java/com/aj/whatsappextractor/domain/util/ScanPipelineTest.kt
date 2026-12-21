package com.aj.whatsappextractor.domain.util

import com.aj.whatsappextractor.domain.model.DeviceContact
import com.aj.whatsappextractor.domain.model.PhoneEntry
import com.aj.whatsappextractor.domain.model.WhatsAppKind
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * End-to-end test of the scan pipeline's pure logic:
 * detect -> classify confirmed -> de-duplicate -> export.
 *
 * The key invariant verified here is that the exported file contains ONLY
 * confirmed WhatsApp numbers; unverified device contacts never leak in.
 */
class ScanPipelineTest {

    private val alice = DeviceContact(
        1, "Alice", listOf(
            PhoneEntry("+1 415 555 2671", "+14155552671"),
            PhoneEntry("415-555-0000", "+14155550000")
        )
    )
    private val bob = DeviceContact(
        2, "Bob", listOf(PhoneEntry("+1 555 000 9999", "+15550009999"))
    )
    private val carol = DeviceContact(
        3, "Carol", listOf(PhoneEntry("+14155552671", "+14155552671"))
    )

    @Test
    fun `exported CSV contains only confirmed numbers and never unverified ones`() {
        val confirmedNumbers = setOf("+14155552671")
        val kindByNumber = mapOf("+14155552671" to WhatsAppKind.PERSONAL)

        val confirmed = Classifier.confirmed(
            listOf(alice, bob, carol),
            confirmedNumbers,
            kindByNumber
        )
        val (deduped, removed) = Deduplicator.dedupe(confirmed) { it.normalizedPhone }

        // Alice and Carol both have the same confirmed number -> one duplicate removed.
        assertTrue(removed >= 1)

        val csv = Exporter.toCsv(deduped, includeNames = true)
        assertTrue("confirmed number must be present", csv.contains("+14155552671"))
        assertFalse("unverified Bob must NEVER appear in the export", csv.contains("+15550009999"))
        assertFalse("unconfirmed Alice number must not appear", csv.contains("+14155550000"))
    }

    @Test
    fun `unverified list excludes confirmed contacts`() {
        val confirmedNumbers = setOf("+14155552671")
        val unverified = Classifier.unverified(listOf(alice, bob, carol), confirmedNumbers)
        // Alice and Carol are confirmed -> only Bob is unverified.
        assertTrue(unverified.size == 1)
        assertTrue(unverified[0].displayName == "Bob")
    }
}
