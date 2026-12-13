package com.aj.whatsappextractor.di

import android.content.ContentResolver
import android.content.Context
import androidx.room.Room
import com.aj.whatsappextractor.data.local.AppDatabase
import com.aj.whatsappextractor.data.repository.ContactScanRepository
import com.aj.whatsappextractor.domain.util.PhoneNormalizer
import com.aj.whatsappextractor.util.DeviceRegion

/**
 * Lightweight, manual dependency wiring (no DI framework needed).
 *
 * A single [AppDatabase] instance is reused for the process lifetime.
 */
object AppModule {

    @Volatile
    private var db: AppDatabase? = null

    private fun database(context: Context): AppDatabase {
        return db ?: synchronized(this) {
            db ?: Room.databaseBuilder(
                context.applicationContext,
                AppDatabase::class.java,
                AppDatabase.NAME
            ).fallbackToDestructiveMigration().build().also { db = it }
        }
    }

    fun repository(context: Context): ContactScanRepository {
        val appContext = context.applicationContext
        val region = DeviceRegion.resolve(appContext)
        val normalizer = PhoneNormalizer.fromRegion(region)
        val resolver: ContentResolver = appContext.contentResolver
        return ContactScanRepository(resolver, normalizer, database(appContext))
    }
}
