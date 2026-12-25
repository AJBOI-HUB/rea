package com.ajstudios.ajscanpro.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class PageSelectionParserTest {
    @Test
    fun parsesRangesAndPreservesTheRequestedOrder() {
        assertEquals(listOf(2, 3, 4, 0), PageSelectionParser.parse("3-5, 1", pageCount = 6))
    }

    @Test
    fun removesDuplicatePageReferences() {
        assertEquals(listOf(0, 1, 2), PageSelectionParser.parse("1, 1-3, 2", pageCount = 3))
    }

    @Test
    fun rejectsInvalidOrOutOfRangeSelections() {
        assertThrows(IllegalArgumentException::class.java) { PageSelectionParser.parse("0, 2", pageCount = 4) }
        assertThrows(IllegalArgumentException::class.java) { PageSelectionParser.parse("4-2", pageCount = 4) }
        assertThrows(IllegalArgumentException::class.java) { PageSelectionParser.parse("1-8", pageCount = 4) }
        assertThrows(IllegalArgumentException::class.java) { PageSelectionParser.parse("", pageCount = 4) }
    }
}
