package com.aj.whatsappextractor.domain.util

/**
 * Generic, order-preserving de-duplication.
 *
 * Returns the list with the first occurrence of each key kept, plus the number
 * of duplicates that were removed.
 */
object Deduplicator {

    fun <T> dedupe(items: List<T>, keyOf: (T) -> String): Pair<List<T>, Int> {
        val seen = LinkedHashSet<String>()
        val out = mutableListOf<T>()
        var removed = 0
        for (item in items) {
            val key = keyOf(item)
            if (seen.add(key)) {
                out.add(item)
            } else {
                removed++
            }
        }
        return out to removed
    }
}
