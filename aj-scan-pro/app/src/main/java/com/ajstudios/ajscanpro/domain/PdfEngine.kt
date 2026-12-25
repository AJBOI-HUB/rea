package com.ajstudios.ajscanpro.domain

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.pdf.PdfDocument
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import java.io.File
import java.io.FileOutputStream
import kotlin.math.max
import kotlin.math.min

/** Local PDF creation/rendering. All import, merge and extraction work stays on-device. */
enum class SignaturePlacement { BOTTOM_LEFT, BOTTOM_CENTER, BOTTOM_RIGHT }

object PdfEngine {
    const val A4_WIDTH = 595
    const val A4_HEIGHT = 842
    private const val PAGE_MARGIN = 28f
    private const val MAX_RENDER_WIDTH = 1400
    private const val MAX_RENDER_HEIGHT = 2000
    private const val MAX_CONVERSION_PAGES = 500
    private const val MAX_TEXT_CHARACTERS = 200_000

    fun createFromImagePaths(imagePaths: List<String>, output: File) {
        require(imagePaths.isNotEmpty()) { "Add at least one image to create a PDF." }
        require(imagePaths.size <= MAX_CONVERSION_PAGES) { "Creating more than $MAX_CONVERSION_PAGES pages at once is not supported." }
        writeDocument(output) { pdf ->
            imagePaths.forEachIndexed { index, path ->
                val bitmap = ImageProcessor.loadForPreview(path)
                try {
                    appendBitmap(pdf, bitmap, index + 1)
                } finally {
                    bitmap.recycle()
                }
            }
        }
    }

    fun createFromBitmaps(bitmaps: List<Bitmap>, output: File) {
        require(bitmaps.isNotEmpty()) { "The PDF needs at least one page." }
        require(bitmaps.size <= MAX_CONVERSION_PAGES) { "Creating more than $MAX_CONVERSION_PAGES pages at once is not supported." }
        writeDocument(output) { pdf ->
            bitmaps.forEachIndexed { index, bitmap -> appendBitmap(pdf, bitmap, index + 1) }
        }
    }

    fun createTextPdf(text: String, output: File) {
        require(text.length <= MAX_TEXT_CHARACTERS) { "Text longer than $MAX_TEXT_CHARACTERS characters is not supported in one PDF." }
        val content = text.ifBlank { " " }
        val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(25, 35, 48)
            textSize = 12f
        }
        val layout = StaticLayout.Builder.obtain(content, 0, content.length, paint, A4_WIDTH - 88)
            .setAlignment(Layout.Alignment.ALIGN_NORMAL)
            .setIncludePad(true)
            .setLineSpacing(3f, 1f)
            .build()
        val availableHeight = A4_HEIGHT - 88
        writeDocument(output) { pdf ->
            var firstLine = 0
            var pageNumber = 1
            while (firstLine < layout.lineCount) {
                val top = layout.getLineTop(firstLine)
                var lastLine = firstLine
                while (lastLine < layout.lineCount && layout.getLineBottom(lastLine) - top <= availableHeight) {
                    lastLine += 1
                }
                if (lastLine == firstLine) lastLine += 1
                val page = pdf.startPage(pageInfo(pageNumber))
                page.canvas.drawColor(Color.WHITE)
                page.canvas.save()
                page.canvas.translate(44f, 44f - top)
                page.canvas.clipRect(0f, top.toFloat(), (A4_WIDTH - 88).toFloat(), (top + availableHeight).toFloat())
                layout.draw(page.canvas)
                page.canvas.restore()
                pdf.finishPage(page)
                firstLine = lastLine
                pageNumber += 1
            }
        }
    }

    fun pageCount(path: String): Int = openRenderer(File(path)) { it.pageCount }

    fun renderPage(path: String, pageIndex: Int, maxWidth: Int = 1200): Bitmap =
        openRenderer(File(path)) { renderer ->
            require(pageIndex in 0 until renderer.pageCount) { "That PDF page does not exist." }
            renderer.openPage(pageIndex).use { page ->
                val (width, height) = renderSize(page, maxWidth)
                val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
                bitmap.eraseColor(Color.WHITE)
                page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                bitmap
            }
        }

    fun mergePdfPaths(paths: List<String>, output: File) {
        require(paths.size >= 2) { "Choose at least two PDF files to merge." }
        writeDocument(output) { target ->
            var pageNumber = 1
            paths.forEach { path ->
                openRenderer(File(path)) { renderer ->
                    require(pageNumber + renderer.pageCount - 1 <= MAX_CONVERSION_PAGES) {
                        "Merging more than $MAX_CONVERSION_PAGES pages is not supported in one operation."
                    }
                    for (index in 0 until renderer.pageCount) {
                        renderer.openPage(index).use { page ->
                            val bitmap = renderOpenPage(page, MAX_RENDER_WIDTH)
                            try {
                                appendBitmap(target, bitmap, pageNumber++)
                            } finally {
                                bitmap.recycle()
                            }
                        }
                    }
                }
            }
        }
    }

    /** Extract selected one-based pages in the order supplied. */
    fun extractPages(path: String, zeroBasedPages: List<Int>, output: File) {
        require(zeroBasedPages.isNotEmpty()) { "Choose at least one page to extract." }
        require(zeroBasedPages.size <= MAX_CONVERSION_PAGES) { "Extracting more than $MAX_CONVERSION_PAGES pages is not supported in one operation." }
        openRenderer(File(path)) { source ->
            zeroBasedPages.forEach { require(it in 0 until source.pageCount) { "A selected page is outside this PDF." } }
            writeDocument(output) { target ->
                zeroBasedPages.forEachIndexed { outputIndex, sourceIndex ->
                    source.openPage(sourceIndex).use { page ->
                        val bitmap = renderOpenPage(page, MAX_RENDER_WIDTH)
                        try {
                            appendBitmap(target, bitmap, outputIndex + 1)
                        } finally {
                            bitmap.recycle()
                        }
                    }
                }
            }
        }
    }

    fun renderPagesToFiles(path: String, outputDirectory: File, baseName: String): List<File> {
        outputDirectory.mkdirs()
        return openRenderer(File(path)) { renderer ->
            require(renderer.pageCount <= MAX_CONVERSION_PAGES) {
                "Converting more than $MAX_CONVERSION_PAGES pages to images is not supported in one operation."
            }
            buildList {
                for (index in 0 until renderer.pageCount) {
                    renderer.openPage(index).use { page ->
                        val bitmap = renderOpenPage(page, MAX_RENDER_WIDTH)
                        val destination = File(outputDirectory, "${baseName}_page_${(index + 1).toString().padStart(2, '0')}.jpg")
                        try {
                            FileOutputStream(destination).use { stream ->
                                check(bitmap.compress(Bitmap.CompressFormat.JPEG, 94, stream)) {
                                    "Could not save PDF page ${index + 1} as an image."
                                }
                            }
                        } finally {
                            bitmap.recycle()
                        }
                        add(destination)
                    }
                }
            }
        }
    }

    /** Rasterizes pages for an explicit signature export; the source PDF is never overwritten. */
    fun signLastPage(
        path: String,
        signature: Bitmap,
        output: File,
        signatureScale: Float = 0.28f,
        placement: SignaturePlacement = SignaturePlacement.BOTTOM_RIGHT,
    ) {
        openRenderer(File(path)) { renderer ->
            require(renderer.pageCount > 0) { "The PDF has no pages." }
            require(renderer.pageCount <= MAX_CONVERSION_PAGES) {
                "Signing PDFs over $MAX_CONVERSION_PAGES pages is not supported in one operation."
            }
            writeDocument(output) { target ->
                for (index in 0 until renderer.pageCount) {
                    renderer.openPage(index).use { page ->
                        val bitmap = renderOpenPage(page, MAX_RENDER_WIDTH)
                        try {
                            if (index == renderer.pageCount - 1) {
                                appendBitmap(target, bitmap, index + 1, signature, signatureScale, placement)
                            } else {
                                appendBitmap(target, bitmap, index + 1)
                            }
                        } finally {
                            bitmap.recycle()
                        }
                    }
                }
            }
        }
    }

    fun parsePageSelection(selection: String, pageCount: Int): List<Int> =
        PageSelectionParser.parse(selection, pageCount)

    private fun appendBitmap(
        pdf: PdfDocument,
        source: Bitmap,
        pageNumber: Int,
        overlay: Bitmap? = null,
        signatureScale: Float = 0.28f,
        placement: SignaturePlacement = SignaturePlacement.BOTTOM_RIGHT,
    ) {
        val page = pdf.startPage(pageInfo(pageNumber))
        val canvas = page.canvas
        canvas.drawColor(Color.WHITE)
        val contentWidth = A4_WIDTH - PAGE_MARGIN * 2
        val contentHeight = A4_HEIGHT - PAGE_MARGIN * 2
        val ratio = min(contentWidth / source.width, contentHeight / source.height)
        val width = source.width * ratio
        val height = source.height * ratio
        val destination = RectF(
            (A4_WIDTH - width) / 2f,
            (A4_HEIGHT - height) / 2f,
            (A4_WIDTH + width) / 2f,
            (A4_HEIGHT + height) / 2f,
        )
        canvas.drawBitmap(source, null, destination, Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
        if (overlay != null) {
            val signatureWidth = A4_WIDTH * signatureScale.coerceIn(0.12f, 0.5f)
            val signatureHeight = signatureWidth * overlay.height / overlay.width
            val left = when (placement) {
                SignaturePlacement.BOTTOM_LEFT -> PAGE_MARGIN
                SignaturePlacement.BOTTOM_CENTER -> (A4_WIDTH - signatureWidth) / 2f
                SignaturePlacement.BOTTOM_RIGHT -> A4_WIDTH - PAGE_MARGIN - signatureWidth
            }
            val signatureRect = RectF(
                left,
                A4_HEIGHT - PAGE_MARGIN - signatureHeight - 28f,
                left + signatureWidth,
                A4_HEIGHT - PAGE_MARGIN - 28f,
            )
            canvas.drawBitmap(overlay, null, signatureRect, Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
        }
        pdf.finishPage(page)
    }

    private fun renderOpenPage(page: PdfRenderer.Page, maxWidth: Int): Bitmap {
        val (width, height) = renderSize(page, maxWidth)
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        bitmap.eraseColor(Color.WHITE)
        page.render(bitmap, Rect(0, 0, width, height), null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
        return bitmap
    }

    private fun renderSize(page: PdfRenderer.Page, maxWidth: Int): Pair<Int, Int> {
        val scale = min(maxWidth.toFloat() / page.width, MAX_RENDER_HEIGHT.toFloat() / page.height)
        return max(1, (page.width * scale).toInt()) to max(1, (page.height * scale).toInt())
    }

    private fun pageInfo(number: Int): PdfDocument.PageInfo =
        PdfDocument.PageInfo.Builder(A4_WIDTH, A4_HEIGHT, number).create()

    private fun <T> openRenderer(file: File, action: (PdfRenderer) -> T): T {
        require(file.isFile) { "The PDF file is unavailable." }
        val descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
        return descriptor.use { pfd -> PdfRenderer(pfd).use(action) }
    }

    private fun writeDocument(output: File, action: (PdfDocument) -> Unit) {
        output.parentFile?.mkdirs()
        val document = PdfDocument()
        try {
            action(document)
            FileOutputStream(output).use { stream -> document.writeTo(stream) }
        } catch (failure: Throwable) {
            output.delete()
            throw failure
        } finally {
            document.close()
        }
    }
}
