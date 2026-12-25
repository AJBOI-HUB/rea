package com.ajstudios.ajscanpro.data

import android.content.Context

class SettingsStore(context: Context) {
    private val preferences = context.applicationContext.getSharedPreferences("aj_scan_settings", Context.MODE_PRIVATE)

    var themeMode: String
        get() = preferences.getString(KEY_THEME, THEME_DARK) ?: THEME_DARK
        set(value) {
            preferences.edit().putString(KEY_THEME, value).apply()
        }

    var hasCompletedOnboarding: Boolean
        get() = preferences.getBoolean(KEY_ONBOARDING, false)
        set(value) {
            preferences.edit().putBoolean(KEY_ONBOARDING, value).apply()
        }

    companion object {
        const val THEME_DARK = "dark"
        const val THEME_LIGHT = "light"
        const val THEME_SYSTEM = "system"
        private const val KEY_THEME = "theme_mode"
        private const val KEY_ONBOARDING = "onboarding_done"
    }
}
