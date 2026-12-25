package com.ajstudios.ajscanpro.domain

import android.content.Context
import android.net.Uri
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognizer
import com.google.mlkit.vision.text.latin.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * ML Kit Text Recognition v2 using the bundled Latin model. No network request or model
 * download is needed for English/Latin-script OCR after installation.
 */
class OcrEngine(context: Context) {
    private val appContext = context.applicationContext

    suspend fun recognizeFile(file: File, isPdf: Boolean): String = withContext(Dispatchers.IO) {
        require(file.isFile) { "The document file is unavailable." }
        val recognizer: TextRecognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        try {
            if (isPdf) recognizePdf(file, recognizer) else recognizeImage(file, recognizer)
        } finally {
            recognizer.close()
        }
    }

    private fun recognizeImage(file: File, recognizer: TextRecognizer): String {
        val input = InputImage.fromFilePath(appContext, Uri.fromFile(file))
        return extractText(Tasks.await(recognizer.process(input)))
    }

    private fun recognizePdf(file: File, recognizer: TextRecognizer): String {
        val pages = PdfEngine.pageCount(file.absolutePath)
        require(pages <= MAX_PDF_PAGES) {
            "This PDF has $pages pages. OCR is limited to $MAX_PDF_PAGES pages per run to protect memory and battery."
        }
        return buildString {
            for (index in 0 until pages) {
                val bitmap = PdfEngine.renderPage(file.absolutePath, index, maxWidth = 1500)
                try {
                    val text = extractText(Tasks.await(recognizer.process(InputImage.fromBitmap(bitmap, 0))))
                    if (text.isNotBlank()) {
                        if (isNotEmpty()) append("\n\n")
                        append("— Page ${index + 1} —\n")
                        append(text)
                    }
                } finally {
                    bitmap.recycle()
                }
            }
        }
    }

    private fun extractText(result: com.google.mlkit.vision.text.Text): String =
        result.textBlocks.joinToString("\n\n") { block ->
            block.lines.joinToString("\n") { line -> line.text }
        }.trim()

    private companion object {
        const val MAX_PDF_PAGES = 300
    }
}
