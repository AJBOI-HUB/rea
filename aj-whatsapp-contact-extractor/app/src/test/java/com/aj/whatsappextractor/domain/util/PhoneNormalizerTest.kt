package com.aj.whatsappextractor.domain.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PhoneNormalizerTest {

    private val us = PhoneNormalizer.fromRegion("US")
    private val ng = PhoneNormalizer.fromRegion("NG")

    @Test
    fun `already international numbers are kept`() {
        assertEquals("+14155552671", us.normalize("+1 (415) 555-2671"))
        assertEquals("+2348012345678", ng.normalize("+234 801 234 5678"))
    }

    @Test
    fun `national numbers get the default region country code`() {
        assertEquals("+14155552671", us.normalize("4155552671"))
        assertEquals("+2348012345678", ng.normalize("08012345678"))
    }

    @Test
    fun `garbage input is rejected, never silently invented`() {
        assertNull(us.normalize("abc"))
        assertNull(us.normalize(""))
        assertNull(us.normalize("   "))
    }

    @Test
    fun `leading plus with no parseable digits falls back to digits`() {
        // An international-looking but invalid number keeps its digits.
        assertEquals("+999123", us.normalize("+999123"))
    }
}
