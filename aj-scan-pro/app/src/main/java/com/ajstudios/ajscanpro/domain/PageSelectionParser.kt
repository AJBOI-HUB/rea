package com.ajstudios.ajscanpro.domain

/** Parses one-based page selectors such as `1, 3-5` while preserving request order. */
object PageSelectionParser {
    fun parse(selection: String, pageCount: Int): List<Int> {
        require(pageCount > 0) { "The PDF has no pages." }
        val result = linkedSetOf<Int>()
        selection.split(',').map(String::trim).filter(String::isNotEmpty).forEach { token ->
            val range = token.split('-').map(String::trim)
            require(range.size in 1..2) { "Use page numbers such as 1, 3-5." }
            val first = range[0].toIntOrNull() ?: error("Invalid page number: ${range[0]}")
            val last = if (range.size == 2) range[1].toIntOrNull() ?: error("Invalid page range: $token") else first
            require(first >= 1 && last >= first && last <= pageCount) {
                "Page selections must be between 1 and $pageCount."
            }
            for (page in first..last) result += page - 1
        }
        require(result.isNotEmpty()) { "Enter at least one page number." }
        return result.toList()
    }
}
