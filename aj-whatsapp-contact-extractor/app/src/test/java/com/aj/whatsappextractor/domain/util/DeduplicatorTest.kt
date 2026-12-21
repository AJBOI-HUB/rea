package com.aj.whatsappextractor.domain.util

import org.junit.Assert.assertEquals
import org.junit.Test

class DeduplicatorTest {

    @Test
    fun `removes duplicates keeping first occurrence and counts removed`() {
        val items = listOf("a", "b", "a", "c", "b", "a")
        val (out, removed) = Deduplicator.dedupe(items) { it }
        assertEquals(listOf("a", "b", "c"), out)
        assertEquals(3, removed)
    }

    @Test
    fun `no duplicates returns same list and zero removed`() {
        val items = listOf("x", "y", "z")
        val (out, removed) = Deduplicator.dedupe(items) { it }
        assertEquals(items, out)
        assertEquals(0, removed)
    }
}
