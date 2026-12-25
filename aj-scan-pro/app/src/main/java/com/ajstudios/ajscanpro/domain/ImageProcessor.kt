package com.ajstudios.ajscanpro.domain

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import androidx.exifinterface.media.ExifInterface
import java.io.File
import java.io.FileOutputStream
import kotlin.math.max
import kotlin.math.min

/** Offline image preparation used by the scanner and imported-image editor. */
enum class ScanFilter(val label: String) {
    ORIGINAL("Original"),
    AUTO("Auto"),
    DOCUMENT("Document"),
    BLACK_WHITE("B&W"),
    GRAYSCALE("Gray"),
    HIGH_CONTRAST("High contrast"),
    PHOTO("Photo"),
}

object ImageProcessor {
    private const val MAX_SIDE = 2600

    fun loadForPreview(path: String): Bitmap = decodeOriented(File(path), MAX_SIDE)

    fun render(
        path: String,
        rotationDegrees: Int,
        filter: ScanFilter,
        brightness: Float,
        contrast: Float,
        crop: FloatArray? = null,
    ): Bitmap {
        var source = decodeOriented(File(path), MAX_SIDE)
        if (rotationDegrees % 360 != 0) {
            val matrix = Matrix().apply { postRotate(rotationDegrees.toFloat()) }
            val rotated = Bitmap.createBitmap(source, 0, 0, source.width, source.height, matrix, true)
            if (rotated !== source) source.recycle()
            source = rotated
        }

        val filtered = applyFilter(source, filter, brightness, contrast)
        if (filtered !== source) source.recycle()

        if (crop == null || crop.size < 4) return filtered
        val left = (crop[0].coerceIn(0f, 0.95f) * filtered.width).toInt()
        val top = (crop[1].coerceIn(0f, 0.95f) * filtered.height).toInt()
        val right = (crop[2].coerceIn(0.05f, 1f) * filtered.width).toInt()
        val bottom = (crop[3].coerceIn(0.05f, 1f) * filtered.height).toInt()
        val width = (right - left).coerceAtLeast(1)
        val height = (bottom - top).coerceAtLeast(1)
        val safeLeft = left.coerceIn(0, max(0, filtered.width - 1))
        val safeTop = top.coerceIn(0, max(0, filtered.height - 1))
        val safeWidth = min(width, filtered.width - safeLeft)
        val safeHeight = min(height, filtered.height - safeTop)
        val cropped = Bitmap.createBitmap(filtered, safeLeft, safeTop, safeWidth, safeHeight)
        if (cropped !== filtered) filtered.recycle()
        return cropped
    }

    fun writeJpeg(bitmap: Bitmap, file: File, quality: Int = 94) {
        file.parentFile?.mkdirs()
        FileOutputStream(file).use { output ->
            check(bitmap.compress(Bitmap.CompressFormat.JPEG, quality.coerceIn(70, 100), output)) {
                "Could not encode the image."
            }
        }
    }

    private fun decodeOriented(file: File, maxSide: Int): Bitmap {
        require(file.isFile) { "The image file is unavailable." }
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(file.absolutePath, bounds)
        require(bounds.outWidth > 0 && bounds.outHeight > 0) { "The selected file is not a readable image." }

        var sample = 1
        while (max(bounds.outWidth / sample, bounds.outHeight / sample) > maxSide) sample *= 2
        val decoded = BitmapFactory.decodeFile(
            file.absolutePath,
            BitmapFactory.Options().apply {
                inSampleSize = sample
                inPreferredConfig = Bitmap.Config.ARGB_8888
            },
        ) ?: error("The image could not be decoded.")

        val orientation = runCatching {
            ExifInterface(file).getAttributeInt(
                ExifInterface.TAG_ORIENTATION,
                ExifInterface.ORIENTATION_NORMAL,
            )
        }.getOrDefault(ExifInterface.ORIENTATION_NORMAL)
        val matrix = Matrix()
        when (orientation) {
            ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
            ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
            ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
            ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.preScale(-1f, 1f)
            ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.preScale(1f, -1f)
            ExifInterface.ORIENTATION_TRANSPOSE -> {
                matrix.preScale(-1f, 1f)
                matrix.postRotate(270f)
            }
            ExifInterface.ORIENTATION_TRANSVERSE -> {
                matrix.preScale(-1f, 1f)
                matrix.postRotate(90f)
            }
        }
        if (matrix.isIdentity) return decoded
        val oriented = Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true)
        if (oriented !== decoded) decoded.recycle()
        return oriented
    }

    private fun applyFilter(
        source: Bitmap,
        filter: ScanFilter,
        brightness: Float,
        contrast: Float,
    ): Bitmap {
        val saturation = when (filter) {
            ScanFilter.GRAYSCALE, ScanFilter.HIGH_CONTRAST, ScanFilter.BLACK_WHITE -> 0f
            ScanFilter.PHOTO -> 1.14f
            ScanFilter.DOCUMENT -> 0.88f
            else -> 1f
        }
        val filterContrast = when (filter) {
            ScanFilter.AUTO -> 1.12f
            ScanFilter.DOCUMENT -> 1.22f
            ScanFilter.HIGH_CONTRAST -> 1.48f
            else -> 1f
        }
        val actualContrast = (contrast * filterContrast).coerceIn(0.45f, 2.1f)
        val offset = 128f * (1f - actualContrast) + brightness * 255f
        val colorMatrix = ColorMatrix().apply {
            setSaturation(saturation)
            postConcat(
                ColorMatrix(
                    floatArrayOf(
                        actualContrast, 0f, 0f, 0f, offset,
                        0f, actualContrast, 0f, 0f, offset,
                        0f, 0f, actualContrast, 0f, offset,
                        0f, 0f, 0f, 1f, 0f,
                    ),
                ),
            )
        }
        val result = Bitmap.createBitmap(source.width, source.height, Bitmap.Config.ARGB_8888)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { colorFilter = ColorMatrixColorFilter(colorMatrix) }
        Canvas(result).drawBitmap(source, 0f, 0f, paint)

        if (filter != ScanFilter.BLACK_WHITE) return result
        val pixels = IntArray(result.width * result.height)
        result.getPixels(pixels, 0, result.width, 0, 0, result.width, result.height)
        val threshold = (176f - brightness * 80f).coerceIn(96f, 224f)
        for (index in pixels.indices) {
            val pixel = pixels[index]
            val luminance = Color.red(pixel) * 0.299f + Color.green(pixel) * 0.587f + Color.blue(pixel) * 0.114f
            val shade = if (luminance >= threshold) 255 else 0
            pixels[index] = Color.argb(Color.alpha(pixel), shade, shade, shade)
        }
        result.setPixels(pixels, 0, result.width, 0, 0, result.width, result.height)
        return result
    }
}
