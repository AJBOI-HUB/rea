package com.aj.whatsappextractor.data.local

import android.content.ContentResolver
import android.database.DatabaseUtils
import android.provider.ContactsContract
import com.aj.whatsappextractor.domain.model.DeviceContact
import com.aj.whatsappextractor.domain.model.PhoneEntry
import com.aj.whatsappextractor.domain.util.PhoneNormalizer

/**
 * Reads every locally saved contact that owns at least one phone number.
 *
 * Reads from [ContactsContract.CommonDataKinds.Phone], which returns one row per
 * (contact, phone), and groups the rows by contact id. Progress is reported in
 * terms of distinct contacts processed.
 */
class ContactReader(
    private val resolver: ContentResolver,
    private val normalizer: PhoneNormalizer
) {

    fun read(onProgress: (scanned: Int, total: Int) -> Unit): List<DeviceContact> {
        val total = countContacts()
        val map = LinkedHashMap<Long, Pair<String?, MutableList<PhoneEntry>>>()
        var scanned = 0
        val seen = HashSet<Long>()

        val projection = arrayOf(
            ContactsContract.CommonDataKinds.Phone.CONTACT_ID,
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
            ContactsContract.CommonDataKinds.Phone.NUMBER
        )

        resolver.query(
            ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
            projection,
            null,
            null,
            "${ContactsContract.CommonDataKinds.Phone.CONTACT_ID} ASC"
        )?.use { cursor ->
            val idIdx = cursor.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Phone.CONTACT_ID)
            val nameIdx = cursor.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME)
            val numIdx = cursor.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Phone.NUMBER)

            while (cursor.moveToNext()) {
                val id = cursor.getLong(idIdx)
                val name = cursor.getString(nameIdx)
                val raw = cursor.getString(numIdx) ?: ""
                val entry = PhoneEntry(raw, normalizer.normalize(raw))

                val existing = map[id]
                if (existing == null) {
                    map[id] = Pair(name, mutableListOf(entry))
                } else {
                    existing.second.add(entry)
                }

                if (seen.add(id)) {
                    scanned++
                    onProgress(scanned, total)
                }
            }
        }

        onProgress(scanned, total)
        return map.map { (id, pair) -> DeviceContact(id, pair.first, pair.second) }
    }

    private fun countContacts(): Int {
        return try {
            DatabaseUtils.queryNumEntries(
                resolver,
                ContactsContract.Contacts.CONTENT_URI,
                "${ContactsContract.Contacts.IN_VISIBLE_GROUP} = 1"
            ).toInt()
        } catch (_: Exception) {
            0
        }
    }
}
