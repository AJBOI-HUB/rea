package com.aj.whatsappextractor.util

import android.content.Context
import android.content.SharedPreferences

/**
 * Simple, on-device settings store. No analytics, no network.
 */
class Preferences(context: Context) {

    private val sp: SharedPreferences =
        context.getSharedPreferences("aj_prefs", Context.MODE_PRIVATE)

    /** Include contact display names alongside numbers in exported files. */
    var includeNames: Boolean
        get() = sp.getBoolean(KEY_INCLUDE_NAMES, true)
        set(value) = sp.edit().putBoolean(KEY_INCLUDE_NAMES, value).apply()

    /** When true, user-attested manual verifications are merged into exports. */
    var includeManualVerified: Boolean
        get() = sp.getBoolean(KEY_INCLUDE_MANUAL, false)
        set(value) = sp.edit().putBoolean(KEY_INCLUDE_MANUAL, value).apply()

    companion object {
        private const val KEY_INCLUDE_NAMES = "include_names"
        private const val KEY_INCLUDE_MANUAL = "include_manual"
    }
}
