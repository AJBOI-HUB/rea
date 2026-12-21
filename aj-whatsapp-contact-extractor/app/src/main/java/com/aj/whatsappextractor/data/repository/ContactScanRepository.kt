package com.aj.whatsappextractor.data.repository

import android.content.ContentResolver
import com.aj.whatsappextractor.data.local.AppDatabase
import com.aj.whatsappextractor.data.local.ContactReader
import com.aj.whatsappextractor.data.whatsapp.WhatsAppDetector
import com.aj.whatsappextractor.domain.model.ScannedContact
import com.aj.whatsappextractor.domain.model.ScanProgress
import com.aj.whatsappextractor.domain.model.ScanResult
import com.aj.whatsappextractor.domain.model.WhatsAppKind
import com.aj.whatsappextractor.domain.model.VerificationStatus
import com.aj.whatsappextractor.domain.util.Classifier
import com.aj.whatsappextractor.domain.util.Deduplicator
import com.aj.whatsappextractor.domain.util.PhoneNormalizer
import com.google.gson.Gson
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Orchestrates a full scan:
 *   1. read device contacts,
 *   2. detect WhatsApp-linked numbers via the Contacts Provider,
 *   3. normalize + classify + de-duplicate,
 *   4. (optionally) merge user-attested manual verifications,
 *   5. persist a history snapshot.
 *
 * All work runs on the IO dispatcher. The only Android dependency is the
 * [ContentResolver]; the heavy lifting (normalization, classification,
 * de-duplication, formatting) is done by the pure domain utilities so it stays
 * unit-testable.
 */
class ContactScanRepository(
    private val resolver: ContentResolver,
    private val normalizer: PhoneNormalizer,
    private val database: AppDatabase
) {

    private val gson = Gson()

    suspend fun scan(
        includeManual: Boolean,
        onProgress: (ScanProgress) -> Unit
    ): ScanResult = withContext(Dispatchers.IO) {
        onProgress(ScanProgress(0, 1))

        val reader = ContactReader(resolver, normalizer)
        val deviceContacts = reader.read { scanned, total ->
            onProgress(ScanProgress(scanned, total))
        }

        val detection = WhatsAppDetector(resolver, normalizer).detect()

        val confirmed = Classifier.confirmed(
            deviceContacts,
            detection.confirmedNumbers,
            detection.kindByNumber
        )
        val unverified = Classifier.unverified(deviceContacts, detection.confirmedNumbers)

        val (deduped, duplicatesRemoved) = Deduplicator.dedupe(confirmed) { it.normalizedPhone }

        val manual = if (includeManual) loadManualVerifications() else emptyList()

        // Manual entries are appended; de-duplicate again so a number that is
        // both confirmed and manually verified is not listed twice (confirmed wins).
        val merged = Deduplicator.dedupe(deduped + manual) { it.normalizedPhone }.first

        val result = ScanResult(
            totalScanned = deviceContacts.size,
            confirmed = merged.size,
            unverified = unverified.size,
            duplicatesRemoved = duplicatesRemoved,
            confirmedContacts = merged,
            unverifiedContacts = unverified,
            timestamp = System.currentTimeMillis()
        )

        persist(result)
        result
    }

    private suspend fun loadManualVerifications(): List<ScannedContact> {
        return database.manualVerifyDao().getAll().map { e ->
            ScannedContact(
                contactId = -1L,
                displayName = e.name,
                normalizedPhone = e.phone,
                kind = runCatching { WhatsAppKind.valueOf(e.kind) }.getOrDefault(WhatsAppKind.UNKNOWN),
                status = VerificationStatus.MANUAL
            )
        }
    }

    suspend fun persist(result: ScanResult) {
        database.scanHistoryDao().insert(
            com.aj.whatsappextractor.data.local.ScanHistoryEntity(
                timestamp = result.timestamp,
                totalScanned = result.totalScanned,
                confirmed = result.confirmed,
                unverified = result.unverified,
                duplicatesRemoved = result.duplicatesRemoved,
                contactsJson = gson.toJson(result.confirmedContacts)
            )
        )
    }

    suspend fun getHistory(): List<com.aj.whatsappextractor.data.local.ScanHistoryEntity> =
        database.scanHistoryDao().getAll()

    suspend fun getLatest(): com.aj.whatsappextractor.data.local.ScanHistoryEntity? =
        database.scanHistoryDao().getLatest()

    suspend fun clearHistory() {
        database.scanHistoryDao().clear()
        database.manualVerifyDao().clear()
    }

    /**
     * Persists a user-attested manual verification (fallback workflow).
     * This is a human attestation, never an automated registration claim.
     */
    suspend fun saveManualVerification(phone: String, name: String?, kind: String) {
        database.manualVerifyDao().insert(
            com.aj.whatsappextractor.data.local.ManualVerifyEntity(
                phone = phone,
                name = name,
                kind = kind,
                timestamp = System.currentTimeMillis()
            )
        )
    }
}
