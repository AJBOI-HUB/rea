package com.ajstudios.ajscanpro.data

import android.content.ContentResolver
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.provider.OpenableColumns
import com.ajstudios.ajscanpro.domain.ImageProcessor
import com.ajstudios.ajscanpro.domain.PdfEngine
import com.ajstudios.ajscanpro.domain.SignaturePlacement
import com.ajstudios.ajscanpro.security.VaultManager
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.withContext

/** Owns app-private document files and their Room metadata. */
class DocumentRepository(
    context: Context,
    private val documentsDao: DocumentDao,
    private val vaultDao: VaultDao,
    private val vaultManager: VaultManager,
) {
    private val appContext = context.applicationContext
    private val documentsDirectory = File(appContext.filesDir, "documents")
    private val thumbnailsDirectory = File(appContext.filesDir, "thumbnails")
    private val vaultDirectory = File(appContext.filesDir, "vault")
    private val temporaryDirectory = File(appContext.cacheDir, "ajscan-temp")

    val documents: Flow<List<DocumentEntity>> = documentsDao.observeAll()
    val vaultItems: Flow<List<VaultItemEntity>> = vaultDao.observeAll()

    suspend fun prepareStorage() = withContext(Dispatchers.IO) {
        documentsDirectory.mkdirs()
        thumbnailsDirectory.mkdirs()
        vaultDirectory.mkdirs()
        temporaryDirectory.mkdirs()
        cleanupStaleTemporaryFiles()
    }

    fun observeDocument(id: String): Flow<DocumentEntity?> = documentsDao.observeById(id)
    suspend fun getDocument(id: String): DocumentEntity? = withContext(Dispatchers.IO) { documentsDao.getById(id) }
    fun thumbnailFile(id: String): File = File(thumbnailsDirectory, "$id.jpg")

    suspend fun stageImage(uri: Uri): File = withContext(Dispatchers.IO) {
        val details = describeUri(appContext.contentResolver, uri)
        require(isSupportedImageMime(details.mimeType)) { "Choose a JPEG, PNG or WebP image." }
        val safeTitle = titleWithoutExtension(details.displayName)
            .replace(Regex("[^A-Za-z0-9._ -]"), "_")
            .take(48)
            .ifBlank { "image" }
        val output = File(temporaryDirectory, "import_${safeTitle}_${UUID.randomUUID()}${extension(details.displayName, details.mimeType)}")
        copyUri(uri, output)
        output
    }

    suspend fun importUri(uri: Uri): DocumentEntity = withContext(Dispatchers.IO) {
        val details = describeUri(appContext.contentResolver, uri)
        val isPdf = details.mimeType == PDF_MIME || details.displayName.endsWith(".pdf", ignoreCase = true)
        val isImage = isSupportedImageMime(details.mimeType)
        require(isPdf || isImage) {
            "AJ SCAN PRO imports PDF and JPEG, PNG or WebP image files only."
        }
        val id = UUID.randomUUID().toString()
        val mime = if (isPdf) PDF_MIME else details.mimeType
        val fileExtension = if (isPdf) ".pdf" else extension(details.displayName, mime)
        val destination = File(documentsDirectory, "$id$fileExtension")
        copyUri(uri, destination)
        try {
            register(destination, id, titleWithoutExtension(details.displayName), if (isPdf) TYPE_PDF else TYPE_IMAGE, mime)
        } catch (failure: Throwable) {
            destination.delete()
            throw failure
        }
    }

    suspend fun saveImageFromPath(sourcePath: String, title: String): DocumentEntity = withContext(Dispatchers.IO) {
        val source = File(sourcePath)
        require(source.isFile) { "The image is no longer available." }
        val id = UUID.randomUUID().toString()
        val destination = File(documentsDirectory, "$id${extension(source.name, "image/jpeg")}")
        destination.parentFile?.mkdirs()
        source.copyTo(destination, overwrite = false)
        try {
            register(destination, id, cleanTitle(title), TYPE_IMAGE, mimeFromName(destination.name))
        } catch (failure: Throwable) {
            destination.delete()
            throw failure
        }
    }

    suspend fun saveEditedImage(bitmap: Bitmap, title: String): DocumentEntity = withContext(Dispatchers.IO) {
        val id = UUID.randomUUID().toString()
        val destination = File(documentsDirectory, "$id.jpg")
        try {
            ImageProcessor.writeJpeg(bitmap, destination, 95)
            register(destination, id, cleanTitle(title), TYPE_IMAGE, "image/jpeg")
        } catch (failure: Throwable) {
            destination.delete()
            throw failure
        }
    }

    suspend fun createPdfFromImagePaths(paths: List<String>, title: String): DocumentEntity = withContext(Dispatchers.IO) {
        require(paths.isNotEmpty()) { "Scan or select at least one page first." }
        val id = UUID.randomUUID().toString()
        val destination = File(documentsDirectory, "$id.pdf")
        try {
            PdfEngine.createFromImagePaths(paths, destination)
            register(destination, id, cleanTitle(title), TYPE_PDF, PDF_MIME)
        } catch (failure: Throwable) {
            destination.delete()
            throw failure
        }
    }

    suspend fun createPdfFromUris(uris: List<Uri>, title: String): DocumentEntity = withContext(Dispatchers.IO) {
        require(uris.isNotEmpty()) { "Choose one or more images first." }
        val staged = mutableListOf<File>()
        val id = UUID.randomUUID().toString()
        val destination = File(documentsDirectory, "$id.pdf")
        try {
            uris.forEach { uri -> staged += stageUriBlocking(uri, expectedType = TYPE_IMAGE) }
            PdfEngine.createFromImagePaths(staged.map(File::getAbsolutePath), destination)
            register(destination, id, cleanTitle(title), TYPE_PDF, PDF_MIME)
        } catch (failure: Throwable) {
            destination.delete()
            throw failure
        } finally {
            staged.forEach { it.delete() }
        }
    }

    suspend fun createTextPdf(text: String, title: String): DocumentEntity = withContext(Dispatchers.IO) {
        require(text.isNotBlank()) { "Enter some text before creating a PDF." }
        val id = UUID.randomUUID().toString()
        val destination = File(documentsDirectory, "$id.pdf")
        try {
            PdfEngine.createTextPdf(text, destination)
            register(destination, id, cleanTitle(title), TYPE_PDF, PDF_MIME)
        } catch (failure: Throwable) {
            destination.delete()
            throw failure
        }
    }

    suspend fun mergePdfUris(uris: List<Uri>, title: String): DocumentEntity = withContext(Dispatchers.IO) {
        require(uris.size >= 2) { "Choose at least two PDFs to merge." }
        val staged = mutableListOf<File>()
        val id = UUID.randomUUID().toString()
        val destination = File(documentsDirectory, "$id.pdf")
        try {
            uris.forEach { uri -> staged += stageUriBlocking(uri, expectedType = TYPE_PDF) }
            PdfEngine.mergePdfPaths(staged.map(File::getAbsolutePath), destination)
            register(destination, id, cleanTitle(title), TYPE_PDF, PDF_MIME)
        } catch (failure: Throwable) {
            destination.delete()
            throw failure
        } finally {
            staged.forEach { it.delete() }
        }
    }

    suspend fun extractPages(uri: Uri, selection: String, title: String): DocumentEntity = withContext(Dispatchers.IO) {
        val staged = stageUriBlocking(uri, expectedType = TYPE_PDF)
        val id = UUID.randomUUID().toString()
        val destination = File(documentsDirectory, "$id.pdf")
        try {
            val pages = PdfEngine.pageCount(staged.absolutePath)
            val selected = PdfEngine.parsePageSelection(selection, pages)
            PdfEngine.extractPages(staged.absolutePath, selected, destination)
            register(destination, id, cleanTitle(title), TYPE_PDF, PDF_MIME)
        } catch (failure: Throwable) {
            destination.delete()
            throw failure
        } finally {
            staged.delete()
        }
    }

    suspend fun pdfToImages(uri: Uri): List<DocumentEntity> = withContext(Dispatchers.IO) {
        val staged = stageUriBlocking(uri, expectedType = TYPE_PDF)
        val baseTitle = titleWithoutExtension(describeUri(appContext.contentResolver, uri).displayName).ifBlank { "PDF pages" }
        val temporaryPages = File(temporaryDirectory, "render_${UUID.randomUUID()}")
        try {
            val pageFiles = PdfEngine.renderPagesToFiles(staged.absolutePath, temporaryPages, "page")
            pageFiles.mapIndexed { index, page ->
                val id = UUID.randomUUID().toString()
                val destination = File(documentsDirectory, "$id.jpg")
                page.copyTo(destination, overwrite = false)
                try {
                    register(destination, id, "$baseTitle · ${(index + 1).toString().padStart(2, '0')}", TYPE_IMAGE, "image/jpeg")
                } catch (failure: Throwable) {
                    destination.delete()
                    throw failure
                }
            }
        } finally {
            staged.delete()
            temporaryPages.deleteRecursively()
        }
    }

    suspend fun signPdf(
        documentId: String,
        signature: Bitmap,
        signatureScale: Float,
        placement: SignaturePlacement,
    ): DocumentEntity = withContext(Dispatchers.IO) {
        val source = documentsDao.getById(documentId) ?: error("The selected PDF is no longer available.")
        require(source.type == TYPE_PDF) { "Choose a PDF to sign." }
        val id = UUID.randomUUID().toString()
        val destination = File(documentsDirectory, "$id.pdf")
        try {
            PdfEngine.signLastPage(source.path, signature, destination, signatureScale, placement)
            register(destination, id, "${source.title} · signed", TYPE_PDF, PDF_MIME)
        } catch (failure: Throwable) {
            destination.delete()
            throw failure
        }
    }

    suspend fun updateOcr(documentId: String, text: String) = withContext(Dispatchers.IO) {
        val document = documentsDao.getById(documentId) ?: error("The document is no longer available.")
        documentsDao.upsert(document.copy(ocrText = text, updatedAt = System.currentTimeMillis()))
    }

    suspend fun rename(documentId: String, title: String) = withContext(Dispatchers.IO) {
        val document = documentsDao.getById(documentId) ?: error("The document is no longer available.")
        documentsDao.upsert(document.copy(title = cleanTitle(title), updatedAt = System.currentTimeMillis()))
    }

    suspend fun setFavorite(documentId: String, favorite: Boolean) = withContext(Dispatchers.IO) {
        val document = documentsDao.getById(documentId) ?: error("The document is no longer available.")
        documentsDao.upsert(document.copy(isFavorite = favorite, updatedAt = System.currentTimeMillis()))
    }

    suspend fun setCategory(documentId: String, category: String) = withContext(Dispatchers.IO) {
        val document = documentsDao.getById(documentId) ?: error("The document is no longer available.")
        documentsDao.upsert(document.copy(category = cleanTitle(category), updatedAt = System.currentTimeMillis()))
    }

    suspend fun deleteDocument(documentId: String) = withContext(Dispatchers.IO) {
        val document = documentsDao.getById(documentId) ?: return@withContext
        val source = File(document.path)
        if (source.exists() && !source.delete()) error("The document file could not be deleted. Its library entry was kept.")
        thumbnailFile(document.id).delete()
        documentsDao.deleteById(documentId)
    }

    suspend fun moveToVault(documentId: String): VaultItemEntity = withContext(Dispatchers.IO) {
        require(vaultManager.hasPin) { "Set a vault PIN before moving documents into the vault." }
        val document = documentsDao.getById(documentId) ?: error("The document is no longer available.")
        val source = File(document.path)
        require(source.isFile) { "The document file is unavailable." }
        val itemId = UUID.randomUUID().toString()
        val encrypted = File(vaultDirectory, "$itemId.ajv")
        vaultManager.encrypt(source, encrypted)
        val encryptedName = try {
            vaultManager.encryptMetadata(document.title + if (document.type == TYPE_PDF) ".pdf" else extension(source.name, document.mimeType))
        } catch (failure: Throwable) {
            encrypted.delete()
            throw failure
        }
        val item = VaultItemEntity(
            id = itemId,
            encryptedName = encryptedName,
            mimeType = document.mimeType,
            encryptedPath = encrypted.absolutePath,
            originalSize = document.sizeBytes,
            createdAt = System.currentTimeMillis(),
        )
        try {
            vaultDao.upsert(item)
        } catch (failure: Throwable) {
            encrypted.delete()
            throw failure
        }
        thumbnailFile(document.id).delete()
        if (!source.delete()) {
            vaultDao.deleteById(itemId)
            encrypted.delete()
            error("The encrypted copy was written, but the original file could not be removed. The move was rolled back.")
        }
        // If metadata cleanup fails after the source is removed, retain the encrypted item.
        documentsDao.deleteById(documentId)
        item
    }

    suspend fun restoreFromVault(itemId: String): DocumentEntity = withContext(Dispatchers.IO) {
        val item = vaultDao.getById(itemId) ?: error("This vault item is no longer available.")
        val originalName = vaultManager.decryptMetadata(item.encryptedName)
        val id = UUID.randomUUID().toString()
        val isPdf = item.mimeType == PDF_MIME || originalName.endsWith(".pdf", ignoreCase = true)
        val destination = File(documentsDirectory, "$id${if (isPdf) ".pdf" else extension(originalName, item.mimeType)}")
        val document = try {
            vaultManager.decrypt(File(item.encryptedPath), destination)
            register(
                destination,
                id,
                titleWithoutExtension(originalName),
                if (isPdf) TYPE_PDF else TYPE_IMAGE,
                item.mimeType,
            )
        } catch (failure: Throwable) {
            destination.delete()
            throw failure
        }
        // Restore is an explicit move out. Keep the normal document if encrypted cleanup fails.
        vaultDao.deleteById(itemId)
        File(item.encryptedPath).delete()
        document
    }

    suspend fun deleteVaultItem(itemId: String) = withContext(Dispatchers.IO) {
        val item = vaultDao.getById(itemId) ?: return@withContext
        val encrypted = File(item.encryptedPath)
        if (encrypted.exists() && !encrypted.delete()) error("The encrypted file could not be deleted. Its vault entry was kept.")
        vaultDao.deleteById(itemId)
    }

    suspend fun clearVaultAndResetKey() = withContext(Dispatchers.IO) {
        vaultDirectory.listFiles()?.forEach { file ->
            if (file.exists() && !file.delete()) error("${file.name} could not be deleted. The Keystore key was kept.")
        }
        vaultDao.deleteAll()
        vaultManager.resetKeyAndPin()
    }

    suspend fun exportDocument(document: DocumentEntity, destination: Uri) = withContext(Dispatchers.IO) {
        appContext.contentResolver.openOutputStream(destination, "wt")?.use { output ->
            File(document.path).inputStream().use { input -> input.copyTo(output) }
        } ?: error("The selected export destination could not be opened.")
    }

    suspend fun exportText(text: String, destination: Uri) = withContext(Dispatchers.IO) {
        appContext.contentResolver.openOutputStream(destination, "wt")?.bufferedWriter(Charsets.UTF_8)?.use { writer ->
            writer.write(text)
        } ?: error("The selected export destination could not be opened.")
    }

    suspend fun clearTemporaryFiles(preservedPaths: Set<String> = emptySet()): Long = withContext(Dispatchers.IO) {
        val preserved = preservedPaths.mapNotNull { path -> runCatching { File(path).canonicalPath }.getOrNull() }.toSet()
        var removedBytes = 0L
        temporaryDirectory.walkTopDown().toList().sortedByDescending { it.absolutePath.length }.forEach { file ->
            val canonical = runCatching { file.canonicalPath }.getOrNull()
            if (canonical != null && canonical in preserved) return@forEach
            if (file.isFile) {
                val size = file.length()
                if (file.delete()) removedBytes += size
            } else if (file != temporaryDirectory && file.listFiles().isNullOrEmpty()) {
                file.delete()
            }
        }
        temporaryDirectory.mkdirs()
        removedBytes
    }

    suspend fun storageBytes(): Long = withContext(Dispatchers.IO) {
        documentsDirectory.walkTopDown().filter(File::isFile).sumOf(File::length) +
            vaultDirectory.walkTopDown().filter(File::isFile).sumOf(File::length)
    }

    private suspend fun register(
        file: File,
        id: String,
        title: String,
        type: String,
        mimeType: String,
    ): DocumentEntity {
        val now = System.currentTimeMillis()
        val entity = DocumentEntity(
            id = id,
            title = cleanTitle(title),
            path = file.absolutePath,
            type = type,
            mimeType = mimeType,
            sizeBytes = file.length(),
            createdAt = now,
            updatedAt = now,
        )
        runCatching { createThumbnail(entity) }
        try {
            documentsDao.upsert(entity)
        } catch (failure: Throwable) {
            thumbnailFile(entity.id).delete()
            throw failure
        }
        return entity
    }

    private fun createThumbnail(document: DocumentEntity) {
        val thumbnail = thumbnailFile(document.id)
        thumbnail.parentFile?.mkdirs()
        val bitmap = if (document.type == TYPE_PDF) {
            PdfEngine.renderPage(document.path, 0, maxWidth = 540)
        } else {
            decodeThumbnail(File(document.path))
        }
        try {
            FileOutputStream(thumbnail).use { output ->
                check(bitmap.compress(Bitmap.CompressFormat.JPEG, 82, output)) { "Could not create document preview." }
            }
        } finally {
            bitmap.recycle()
        }
    }

    private fun decodeThumbnail(file: File): Bitmap {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(file.absolutePath, bounds)
        require(bounds.outWidth > 0 && bounds.outHeight > 0) { "The image could not be previewed." }
        var sample = 1
        while (bounds.outWidth / sample > 720 || bounds.outHeight / sample > 720) sample *= 2
        return BitmapFactory.decodeFile(
            file.absolutePath,
            BitmapFactory.Options().apply { inSampleSize = sample; inPreferredConfig = Bitmap.Config.ARGB_8888 },
        ) ?: error("The image could not be previewed.")
    }

    private suspend fun stageUriBlocking(uri: Uri, expectedType: String): File {
        val details = describeUri(appContext.contentResolver, uri)
        val isPdf = details.mimeType == PDF_MIME || details.displayName.endsWith(".pdf", ignoreCase = true)
        val actualType = if (isPdf) TYPE_PDF else if (isSupportedImageMime(details.mimeType)) TYPE_IMAGE else "unknown"
        require(actualType == expectedType) { if (expectedType == TYPE_PDF) "Choose PDF files only." else "Choose image files only." }
        val output = File(temporaryDirectory, "stage_${UUID.randomUUID()}${if (isPdf) ".pdf" else extension(details.displayName, details.mimeType)}")
        copyUri(uri, output)
        return output
    }

    private fun copyUri(uri: Uri, destination: File) {
        destination.parentFile?.mkdirs()
        val input = appContext.contentResolver.openInputStream(uri) ?: error("Android could not open the selected file.")
        try {
            input.use { source ->
                FileOutputStream(destination).use { target ->
                    val buffer = ByteArray(COPY_BUFFER_SIZE)
                    var total = 0L
                    while (true) {
                        val count = source.read(buffer)
                        if (count < 0) break
                        total += count
                        require(total <= MAX_DOCUMENT_BYTES) { "Files larger than 500 MB are not supported." }
                        target.write(buffer, 0, count)
                    }
                    require(total > 0L) { "The selected file is empty." }
                }
            }
        } catch (failure: Throwable) {
            destination.delete()
            throw failure
        }
    }

    private fun describeUri(resolver: ContentResolver, uri: Uri): UriDetails {
        var name = uri.lastPathSegment?.substringAfterLast('/') ?: "Imported document"
        resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                val index = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (index >= 0) name = cursor.getString(index) ?: name
            }
        }
        val providedMime = resolver.getType(uri)?.lowercase().orEmpty()
        val mime = when {
            providedMime == PDF_MIME || name.endsWith(".pdf", ignoreCase = true) -> PDF_MIME
            providedMime == "image/jpg" -> "image/jpeg"
            providedMime.startsWith("image/") -> providedMime
            name.endsWith(".png", true) -> "image/png"
            name.endsWith(".webp", true) -> "image/webp"
            name.endsWith(".heic", true) -> "image/heic"
            name.endsWith(".jpg", true) || name.endsWith(".jpeg", true) -> "image/jpeg"
            else -> providedMime
        }
        return UriDetails(name, mime)
    }

    private fun cleanupStaleTemporaryFiles() {
        val cutoff = System.currentTimeMillis() - TEMP_FILE_MAX_AGE_MS
        temporaryDirectory.listFiles()?.forEach { file ->
            if (file.lastModified() < cutoff) file.deleteRecursively()
        }
    }

    private fun isSupportedImageMime(mimeType: String): Boolean =
        mimeType.lowercase() in setOf("image/jpeg", "image/png", "image/webp")

    private fun extension(name: String, mimeType: String): String {
        val nameExtension = name.substringAfterLast('.', "").lowercase()
        val safe = when (nameExtension) {
            "jpg", "jpeg", "png", "webp", "heic", "pdf" -> nameExtension
            else -> when (mimeType.lowercase()) {
                "image/png" -> "png"
                "image/webp" -> "webp"
                "image/heic" -> "heic"
                PDF_MIME -> "pdf"
                else -> "jpg"
            }
        }
        return ".$safe"
    }

    private fun mimeFromName(name: String): String = when (name.substringAfterLast('.', "").lowercase()) {
        "png" -> "image/png"
        "webp" -> "image/webp"
        "heic" -> "image/heic"
        "pdf" -> PDF_MIME
        else -> "image/jpeg"
    }

    private fun titleWithoutExtension(name: String): String = name.substringBeforeLast('.', name).ifBlank { "Imported document" }

    private fun cleanTitle(title: String): String = title.trim().take(120).ifBlank { "Untitled document" }

    private data class UriDetails(val displayName: String, val mimeType: String)

    companion object {
        const val TYPE_PDF = "pdf"
        const val TYPE_IMAGE = "image"
        const val PDF_MIME = "application/pdf"
        private const val MAX_DOCUMENT_BYTES = 500L * 1024L * 1024L
        private const val COPY_BUFFER_SIZE = 64 * 1024
        private const val TEMP_FILE_MAX_AGE_MS = 24L * 60L * 60L * 1000L
    }
}
