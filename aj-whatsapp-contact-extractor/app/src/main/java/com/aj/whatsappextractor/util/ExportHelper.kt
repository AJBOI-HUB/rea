package com.aj.whatsappextractor.util

import android.content.Context
import android.content.Intent
import android.net.Uri
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Helpers for exporting files via the Storage Access Framework (SAF).
 *
 * We use [Intent.ACTION_CREATE_DOCUMENT] so the user picks exactly where the
 * file is written. The app never writes to arbitrary shared storage and never
 * requests WRITE_EXTERNAL_STORAGE.
 */
object ExportHelper {

    const val MIME_CSV = "text/csv"
    const val MIME_TXT = "text/plain"
    const val MIME_VCF = "text/vcard"

    fun buildIntent(mimeType: String, extension: String): Intent {
        val stamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
        return Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = mimeType
            putExtra(Intent.EXTRA_TITLE, "whatsapp_contacts_$stamp.$extension")
        }
    }

    /**
     * Writes [content] to the user-selected [uri]. Returns true on success.
     */
    fun write(context: Context, uri: Uri, content: String): Boolean {
        return try {
            context.contentResolver.openOutputStream(uri)?.use { os ->
                os.write(content.toByteArray(Charsets.UTF_8))
                os.flush()
            }
            true
        } catch (_: Exception) {
            false
        }
    }

    /** Deep link that opens a number inside WhatsApp for the user to verify. */
    fun whatsAppVerifyUri(phone: String): Uri =
        Uri.parse("https://wa.me/${phone.removePrefix("+")}")
}
