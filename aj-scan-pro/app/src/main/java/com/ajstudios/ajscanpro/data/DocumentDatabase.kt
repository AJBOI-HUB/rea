package com.ajstudios.ajscanpro.data

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Index
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

@Entity(
    tableName = "documents",
    indices = [Index(value = ["createdAt"]), Index(value = ["type"])],
)
data class DocumentEntity(
    @PrimaryKey val id: String,
    val title: String,
    val path: String,
    val type: String,
    val mimeType: String,
    val sizeBytes: Long,
    val createdAt: Long,
    val updatedAt: Long,
    val category: String = "Unfiled",
    val isFavorite: Boolean = false,
    val ocrText: String = "",
)

@Entity(tableName = "vault_items")
data class VaultItemEntity(
    @PrimaryKey val id: String,
    val encryptedName: String,
    val mimeType: String,
    val encryptedPath: String,
    val originalSize: Long,
    val createdAt: Long,
)

@Dao
interface DocumentDao {
    @Query("SELECT * FROM documents ORDER BY createdAt DESC")
    fun observeAll(): Flow<List<DocumentEntity>>

    @Query("SELECT * FROM documents WHERE id = :id LIMIT 1")
    fun observeById(id: String): Flow<DocumentEntity?>

    @Query("SELECT * FROM documents WHERE id = :id LIMIT 1")
    suspend fun getById(id: String): DocumentEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(document: DocumentEntity)

    @Query("DELETE FROM documents WHERE id = :id")
    suspend fun deleteById(id: String)
}

@Dao
interface VaultDao {
    @Query("SELECT * FROM vault_items ORDER BY createdAt DESC")
    fun observeAll(): Flow<List<VaultItemEntity>>

    @Query("SELECT * FROM vault_items WHERE id = :id LIMIT 1")
    suspend fun getById(id: String): VaultItemEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(item: VaultItemEntity)

    @Query("DELETE FROM vault_items WHERE id = :id")
    suspend fun deleteById(id: String)

    @Query("DELETE FROM vault_items")
    suspend fun deleteAll()
}

@Database(
    entities = [DocumentEntity::class, VaultItemEntity::class],
    version = 1,
    exportSchema = false,
)
abstract class DocumentDatabase : RoomDatabase() {
    abstract fun documents(): DocumentDao
    abstract fun vault(): VaultDao

    companion object {
        @Volatile
        private var instance: DocumentDatabase? = null

        fun get(context: Context): DocumentDatabase = instance ?: synchronized(this) {
            instance ?: Room.databaseBuilder(
                context.applicationContext,
                DocumentDatabase::class.java,
                "aj_scan_pro.db",
            ).build().also { instance = it }
        }
    }
}
