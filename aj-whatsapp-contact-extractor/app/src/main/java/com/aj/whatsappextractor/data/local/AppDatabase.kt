package com.aj.whatsappextractor.data.local

import androidx.room.*

/**
 * Room type converters for persisting scan snapshots and enum values.
 */
class Converters {
    private val gson = com.google.gson.Gson()

    @TypeConverter
    fun contactsToJson(list: List<com.aj.whatsappextractor.domain.model.ScannedContact>): String =
        gson.toJson(list)

    @TypeConverter
    fun contactsFromJson(json: String): List<com.aj.whatsappextractor.domain.model.ScannedContact> {
        val type = object : com.google.gson.reflect.TypeToken<List<com.aj.whatsappextractor.domain.model.ScannedContact>>() {}.type
        return gson.fromJson(json, type) ?: emptyList()
    }

    @TypeConverter
    fun kindToString(kind: com.aj.whatsappextractor.domain.model.WhatsAppKind): String = kind.name

    @TypeConverter
    fun stringToKind(value: String): com.aj.whatsappextractor.domain.model.WhatsAppKind =
        runCatching { com.aj.whatsappextractor.domain.model.WhatsAppKind.valueOf(value) }
            .getOrDefault(com.aj.whatsappextractor.domain.model.WhatsAppKind.UNKNOWN)
}

@Entity(tableName = "scan_history")
data class ScanHistoryEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val timestamp: Long,
    val totalScanned: Int,
    val confirmed: Int,
    val unverified: Int,
    val duplicatesRemoved: Int,
    val contactsJson: String
)

@Dao
interface ScanHistoryDao {
    @Insert
    suspend fun insert(entity: ScanHistoryEntity): Long

    @Query("SELECT * FROM scan_history ORDER BY timestamp DESC")
    suspend fun getAll(): List<ScanHistoryEntity>

    @Query("SELECT * FROM scan_history ORDER BY timestamp DESC LIMIT 1")
    suspend fun getLatest(): ScanHistoryEntity?

    @Query("DELETE FROM scan_history")
    suspend fun clear()

    @Query("SELECT COUNT(*) FROM scan_history")
    suspend fun count(): Int
}

@Entity(tableName = "manual_verifications")
data class ManualVerifyEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    @ColumnInfo(name = "phone") val phone: String,
    @ColumnInfo(name = "name") val name: String?,
    @ColumnInfo(name = "kind") val kind: String,
    @ColumnInfo(name = "timestamp") val timestamp: Long
)

@Dao
interface ManualVerifyDao {
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(entity: ManualVerifyEntity)

    @Query("SELECT * FROM manual_verifications")
    suspend fun getAll(): List<ManualVerifyEntity>

    @Query("DELETE FROM manual_verifications")
    suspend fun clear()
}

@Database(
    entities = [ScanHistoryEntity::class, ManualVerifyEntity::class],
    version = 1,
    exportSchema = false
)
@TypeConverters(Converters::class)
abstract class AppDatabase : RoomDatabase() {
    abstract fun scanHistoryDao(): ScanHistoryDao
    abstract fun manualVerifyDao(): ManualVerifyDao

    companion object {
        const val NAME = "aj_whatsapp_extractor.db"
    }
}
