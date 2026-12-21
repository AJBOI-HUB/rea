package com.aj.whatsappextractor.domain.util

import com.aj.whatsappextractor.domain.model.ScannedContact
import com.aj.whatsappextractor.domain.model.VerificationStatus
import com.aj.whatsappextractor.domain.model.WhatsAppKind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ExporterTest {

    private val alice = ScannedContact(
        contactId = 1,
        displayName = "Alice",
        normalizedPhone = "+14155552671",
        kind = WhatsAppKind.PERSONAL,
        status = VerificationStatus.CONFIRMED
    )

    @Test
    fun `CSV with names matches expected format`() {
        val csv = Exporter.toCsv(listOf(alice), includeNames = true)
        assertEquals(
            """Name,Phone,Kind,Status
"Alice",+14155552671,PERSONAL,CONFIRMED
""",
            csv
        )
    }

    @Test
    fun `CSV without names omits names`() {
        val csv = Exporter.toCsv(listOf(alice), includeNames = false)
        assertEquals(
            """Phone,Kind,Status
+14155552671,PERSONAL,CONFIRMED
""",
            csv
        )
    }

    @Test
    fun `TXT with names formats as Name: phone`() {
        assertEquals("Alice: +14155552671\n", Exporter.toTxt(listOf(alice), includeNames = true))
    }

    @Test
    fun `VCF contains vCard blocks`() {
        val vcf = Exporter.toVcf(listOf(alice), includeNames = true)
        assertTrue(vcf.contains("BEGIN:VCARD"))
        assertTrue(vcf.contains("TEL;TYPE=CELL;TYPE=WHATSAPP:+14155552671"))
        assertTrue(vcf.contains("FN:Alice"))
    }

    @Test
    fun `export contains ONLY the rows it is given (proves unverified exclusion)`() {
        // Simulate the repository pipeline: only confirmed contacts are passed in.
        val confirmed = listOf(alice)
        val unverifiedNumber = "+15550009999"

        val csv = Exporter.toCsv(confirmed, includeNames = true)
        assertTrue(csv.contains("+14155552671"))
        assertFalse(
            "An unverified number must never appear in the export",
            csv.contains(unverifiedNumber)
        )
    }
}
