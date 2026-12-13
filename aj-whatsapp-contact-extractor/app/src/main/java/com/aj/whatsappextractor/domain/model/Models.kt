package com.aj.whatsappextractor.domain.model

/**
 * Which WhatsApp product a confirmed number is associated with.
 */
enum class WhatsAppKind {
    PERSONAL,   // com.whatsapp
    BUSINESS,   // com.whatsapp.w4b
    UNKNOWN
}

/**
 * Verification status of a contact relative to WhatsApp.
 *
 * - CONFIRMED: the Android Contacts Provider exposes this number as a
 *   WhatsApp-linked contact (the legitimate, system-attested signal).
 * - UNVERIFIED: a locally saved contact that Android does NOT expose as
 *   WhatsApp-linked. We never assume it is registered.
 * - MANUAL: the user explicitly attested the number in the manual
 *   verification workflow (opening it inside WhatsApp). This is a human
 *   attestation, not an automated claim by the app.
 */
enum class VerificationStatus {
    CONFIRMED,
    UNVERIFIED,
    MANUAL
}

/**
 * A single phone number for a device contact, with its raw and normalized forms.
 */
data class PhoneEntry(
    val raw: String,
    val normalized: String?
)

/**
 * A contact as read from the device's local contacts store.
 */
data class DeviceContact(
    val contactId: Long,
    val displayName: String?,
    val phones: List<PhoneEntry>
)

/**
 * A contact after it has been classified for WhatsApp linkage.
 */
data class ScannedContact(
    val contactId: Long,
    val displayName: String?,
    val normalizedPhone: String,
    val kind: WhatsAppKind,
    val status: VerificationStatus
)

/**
 * Scan progress reported to the UI.
 */
data class ScanProgress(
    val scanned: Int,
    val total: Int
) {
    val percent: Int
        get() = if (total <= 0) 0 else ((scanned * 100L) / total.coerceAtLeast(1)).toInt().coerceIn(0, 100)
}

/**
 * Aggregate result of a scan, ready to be displayed and exported.
 */
data class ScanResult(
    val totalScanned: Int,
    val confirmed: Int,
    val unverified: Int,
    val duplicatesRemoved: Int,
    val confirmedContacts: List<ScannedContact>,
    val unverifiedContacts: List<ScannedContact>,
    val timestamp: Long
)
