package com.aj.whatsappextractor.domain.util

import com.aj.whatsappextractor.domain.model.*

/**
 * Pure classification logic that turns raw device contacts + the set of
 * confirmed WhatsApp numbers into [ScannedContact] records.
 *
 * This object contains no Android dependencies so it can be unit-tested on the
 * JVM.
 */
object Classifier {

    /**
     * Builds a [ScannedContact] for every (contact, phone) pair whose normalized
     * phone appears in [confirmedNumbers].
     */
    fun confirmed(
        deviceContacts: List<DeviceContact>,
        confirmedNumbers: Set<String>,
        kindByNumber: Map<String, WhatsAppKind>
    ): List<ScannedContact> {
        val out = mutableListOf<ScannedContact>()
        for (dc in deviceContacts) {
            for (phone in dc.phones) {
                val norm = phone.normalized ?: continue
                if (confirmedNumbers.contains(norm)) {
                    out.add(
                        ScannedContact(
                            contactId = dc.contactId,
                            displayName = dc.displayName,
                            normalizedPhone = norm,
                            kind = kindByNumber[norm] ?: WhatsAppKind.UNKNOWN,
                            status = VerificationStatus.CONFIRMED
                        )
                    )
                }
            }
        }
        return out
    }

    /**
     * Builds a [ScannedContact] for every device contact that has NO phone in
     * [confirmedNumbers]. Each contact is emitted once (the first usable phone).
     */
    fun unverified(
        deviceContacts: List<DeviceContact>,
        confirmedNumbers: Set<String>
    ): List<ScannedContact> {
        val out = mutableListOf<ScannedContact>()
        val emitted = mutableSetOf<Long>()
        for (dc in deviceContacts) {
            if (emitted.contains(dc.contactId)) continue
            val hasConfirmed = dc.phones.any {
                it.normalized != null && confirmedNumbers.contains(it.normalized)
            }
            if (!hasConfirmed) {
                emitted.add(dc.contactId)
                val firstPhone = dc.phones.firstOrNull { it.normalized != null }?.normalized ?: ""
                out.add(
                    ScannedContact(
                        contactId = dc.contactId,
                        displayName = dc.displayName,
                        normalizedPhone = firstPhone,
                        kind = WhatsAppKind.UNKNOWN,
                        status = VerificationStatus.UNVERIFIED
                    )
                )
            }
        }
        return out
    }
}
