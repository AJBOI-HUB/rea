package com.aj.whatsappextractor.util

import android.content.Context
import android.telephony.TelephonyManager

/**
 * Determines the device's ISO country code (e.g. "ng", "us") so phone numbers
 * without a leading '+' can be normalized to the correct region.
 */
object DeviceRegion {

    fun resolve(context: Context): String {
        return try {
            val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as TelephonyManager
            (tm.simCountryIso ?: tm.networkCountryIso)
                ?.takeIf { it.length == 2 }
                ?.uppercase()
                ?: "US"
        } catch (_: Exception) {
            "US"
        }
    }
}
