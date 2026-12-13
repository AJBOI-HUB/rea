package com.aj.whatsappextractor.domain.util

import com.aj.whatsappextractor.domain.model.ScannedContact

/**
 * Pure, dependency-free builders for the three export formats.
 *
 * IMPORTANT: these functions format *exactly* the rows they are given. The
 * caller is responsible for passing only confirmed (and, if the user opted in,
 * manually verified) contacts. The export therefore can never contain an
 * unverified number, because unverified contacts are never passed in.
 */
object Exporter {

    fun toCsv(rows: List<ScannedContact>, includeNames: Boolean): String {
        val sb = StringBuilder()
        sb.appendLine(if (includeNames) "Name,Phone,Kind,Status" else "Phone,Kind,Status")
        for (r in rows) {
            val phone = r.normalizedPhone
            val kind = r.kind.name
            val status = r.status.name
            if (includeNames) {
                val safe = (r.displayName ?: "").replace("\"", "\"\"")
                sb.appendLine("\"$safe\",$phone,$kind,$status")
            } else {
                sb.appendLine("$phone,$kind,$status")
            }
        }
        return sb.toString()
    }

    fun toTxt(rows: List<ScannedContact>, includeNames: Boolean): String {
        val sb = StringBuilder()
        for (r in rows) {
            if (includeNames && !r.displayName.isNullOrBlank()) {
                sb.appendLine("${r.displayName}: ${r.normalizedPhone}")
            } else {
                sb.appendLine(r.normalizedPhone)
            }
        }
        return sb.toString()
    }

    fun toVcf(rows: List<ScannedContact>, includeNames: Boolean): String {
        val sb = StringBuilder()
        for (r in rows) {
            sb.appendLine("BEGIN:VCARD")
            sb.appendLine("VERSION:3.0")
            if (includeNames && !r.displayName.isNullOrBlank()) {
                sb.appendLine("FN:${r.displayName}")
                sb.appendLine("N:${r.displayName};;;;")
            } else {
                sb.appendLine("FN:${r.normalizedPhone}")
            }
            sb.appendLine("TEL;TYPE=CELL;TYPE=WHATSAPP:${r.normalizedPhone}")
            sb.appendLine("END:VCARD")
        }
        return sb.toString()
    }
}
