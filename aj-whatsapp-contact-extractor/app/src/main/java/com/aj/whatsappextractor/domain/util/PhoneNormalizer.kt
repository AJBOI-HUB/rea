package com.aj.whatsappextractor.domain.util

import com.google.i18n.phonenumbers.PhoneNumberUtil
import com.google.i18n.phonenumbers.Phonenumber

/**
 * Normalizes phone numbers into E.164 international format (+<countryCode><nationalNumber>).
 *
 * Implementation notes:
 * - Uses Google's libphonenumber, the same library Android itself uses for
 *   phone normalization.
 * - [defaultRegion] is supplied from the device's SIM / network country so that
 *   local numbers without a leading '+' are interpreted correctly.
 * - Numbers that cannot be parsed are returned as a best-effort digit string
 *   (with a leading '+' preserved if present). We never invent a country code.
 */
class PhoneNormalizer(private val defaultRegion: String) {

    private val util: PhoneNumberUtil = PhoneNumberUtil.getInstance()

    fun normalize(raw: String): String? {
        if (raw.isBlank()) return null
        val cleaned = raw.replace(Regex("[^0-9+]"), "")
        if (cleaned.isEmpty()) return null

        return try {
            val number: Phonenumber.PhoneNumber = util.parse(cleaned, defaultRegion)
            util.format(number, PhoneNumberUtil.PhoneNumberFormat.E164)
        } catch (_: Exception) {
            // Best-effort fallback: keep an already-international number as-is,
            // otherwise return null so we never silently produce a wrong number.
            if (cleaned.startsWith("+")) cleaned else null
        }
    }

    companion object {
        /**
         * Builds a normalizer using a best-effort region derived from a
         * 2-letter ISO country code (e.g. "ng", "us"). Falls back to "US".
         */
        fun fromRegion(isoCountry: String?): PhoneNormalizer {
            val region = isoCountry
                ?.takeIf { it.length == 2 }
                ?.uppercase()
                ?: "US"
            return PhoneNormalizer(region)
        }
    }
}
