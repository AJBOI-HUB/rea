package com.aj.whatsappextractor

import android.app.Application
import androidx.appcompat.app.AppCompatDelegate

/**
 * Application class.
 *
 * We force night mode on so the UI is always presented in the premium dark
 * theme regardless of the device's system setting.
 */
class AjWhatsAppContactExtractorApp : Application() {

    override fun onCreate() {
        super.onCreate()
        AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_YES)
    }
}
