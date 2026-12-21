package com.aj.whatsappextractor.data.whatsapp

import android.content.ContentResolver
import android.provider.ContactsContract
import com.aj.whatsappextractor.domain.model.WhatsAppKind
import com.aj.whatsappextractor.domain.util.PhoneNormalizer

/**
 * Detects WhatsApp-linked contacts using ONLY the public Android
 * [ContactsContract] API.
 *
 * Legitimate detection strategy
 * -----------------------------
 * WhatsApp (and WhatsApp Business) ship a sync adapter that mirrors the
 * user's address-book contacts into the system contacts database. For every
 * synced contact it writes a [ContactsContract.Data] row whose MIME type is the
 * WhatsApp "profile / message" action:
 *   - personal : vnd.android.cursor.item/vnd.com.whatsapp.profile
 *   - business : vnd.android.cursor.item/vnd.com.whatsapp.w4b.profile
 *
 * The [ContactsContract.Data.DATA1] column of that row holds the exact phone
 * number WhatsApp associated with the contact. Querying for those MIME types
 * therefore yields the set of numbers that Android itself exposes as
 * WhatsApp-linked — a system-attested, privacy-respecting signal.
 *
 * We deliberately do NOT read any private WhatsApp database, root files, or
 * attempt to contact WhatsApp servers. Anything we cannot prove via the
 * Contacts Provider is reported as UNVERIFIED, never as registered.
 */
class WhatsAppDetector(
    private val resolver: ContentResolver,
    private val normalizer: PhoneNormalizer
) {

    data class DetectionResult(
        val confirmedNumbers: Set<String>,
        val kindByNumber: Map<String, WhatsAppKind>
    )

    fun detect(): DetectionResult {
        val confirmed = LinkedHashSet<String>()
        val kindMap = mutableMapOf<String, WhatsAppKind>()

        val projection = arrayOf(
            ContactsContract.Data.MIMETYPE,
            ContactsContract.Data.DATA1
        )
        val selection = "${ContactsContract.Data.MIMETYPE} IN (?,?)"
        val selectionArgs = arrayOf(MIMETYPE_WA, MIMETYPE_WAB)

        resolver.query(
            ContactsContract.Data.CONTENT_URI,
            projection,
            selection,
            selectionArgs,
            null
        )?.use { cursor ->
            val mimeIdx = cursor.getColumnIndexOrThrow(ContactsContract.Data.MIMETYPE)
            val dataIdx = cursor.getColumnIndexOrThrow(ContactsContract.Data.DATA1)
            while (cursor.moveToNext()) {
                val mime = cursor.getString(mimeIdx) ?: continue
                val raw = cursor.getString(dataIdx) ?: continue
                val norm = normalizer.normalize(raw) ?: continue
                confirmed.add(norm)
                val kind = if (mime == MIMETYPE_WAB) WhatsAppKind.BUSINESS else WhatsAppKind.PERSONAL
                val existing = kindMap[norm]
                // Prefer the more specific "business" label if there is a conflict.
                kindMap[norm] = if (existing == WhatsAppKind.BUSINESS) existing else kind
            }
        }

        return DetectionResult(confirmed, kindMap)
    }

    companion object {
        const val MIMETYPE_WA = "vnd.android.cursor.item/vnd.com.whatsapp.profile"
        const val MIMETYPE_WAB = "vnd.android.cursor.item/vnd.com.whatsapp.w4b.profile"
        val ACCOUNT_TYPES = listOf("com.whatsapp", "com.whatsapp.w4b")
    }
}
