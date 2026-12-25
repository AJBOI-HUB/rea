package com.ajstudios.ajscanpro.ui.screens

import android.graphics.Bitmap
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material.icons.filled.RotateRight
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ajstudios.ajscanpro.domain.ImageProcessor
import com.ajstudios.ajscanpro.domain.ScanFilter
import java.io.File
import java.util.UUID
import kotlin.math.abs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun ImageEditorScreen(
    imagePath: String,
    mode: String,
    onAddPage: suspend (String) -> Unit,
    onSaveImage: suspend (String) -> String,
    onCreatePdf: suspend (String) -> String,
    onPageAdded: () -> Unit,
    onSaved: (String) -> Unit,
    onBack: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var rotation by remember(imagePath) { mutableStateOf(0) }
    var filter by remember(imagePath) { mutableStateOf(ScanFilter.AUTO) }
    var brightness by remember(imagePath) { mutableFloatStateOf(0f) }
    var contrast by remember(imagePath) { mutableFloatStateOf(1f) }
    var crop by remember(imagePath) { mutableStateOf(Rect(0.025f, 0.025f, 0.975f, 0.975f)) }
    var preview by remember(imagePath) { mutableStateOf<Bitmap?>(null) }
    val currentCrop by rememberUpdatedState(crop)
    var working by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(imagePath, rotation, filter, brightness, contrast) {
        delay(120)
        runCatching { withContext(Dispatchers.IO) { ImageProcessor.render(imagePath, rotation, filter, brightness, contrast) } }
            .onSuccess { preview = it; message = null }
            .onFailure { message = it.message ?: "The image could not be opened." }
    }
    DisposableEffect(preview) {
        val bitmap = preview
        onDispose { bitmap?.recycle() }
    }

    fun processAndDeliver(deliver: suspend (String) -> String?, afterSave: (String?) -> Unit) {
        if (working) return
        working = true
        message = null
        scope.launch {
            var destination: File? = null
            try {
                val output = File(File(context.cacheDir, "ajscan-temp").apply { mkdirs() }, "edited_${UUID.randomUUID()}.jpg")
                destination = output
                withContext(Dispatchers.IO) {
                    val result = ImageProcessor.render(
                        imagePath,
                        rotation,
                        filter,
                        brightness,
                        contrast,
                        floatArrayOf(crop.left, crop.top, crop.right, crop.bottom),
                    )
                    try {
                        ImageProcessor.writeJpeg(result, output, 95)
                    } finally {
                        result.recycle()
                    }
                }
                val documentId = deliver(output.absolutePath)
                withContext(Dispatchers.IO) {
                    File(imagePath).delete()
                    if (mode != "scan") output.delete()
                }
                afterSave(documentId)
            } catch (failure: Throwable) {
                destination?.delete()
                message = failure.message ?: "The edited page could not be saved."
            } finally {
                working = false
            }
        }
    }

    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack, enabled = !working) { Icon(Icons.Default.ArrowBack, "Back") }
            Column(Modifier.weight(1f)) {
                Text(if (mode == "scan") "Refine scanned page" else "Edit imported image", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                Text("Drag the crop corners · changes are local", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
            }
            IconButton(onClick = { rotation = (rotation + 90) % 360 }, enabled = !working) {
                Icon(Icons.Default.RotateRight, "Rotate 90 degrees", tint = MaterialTheme.colorScheme.primary)
            }
        }

        BoxWithConstraints(Modifier.weight(1f).fillMaxWidth().padding(horizontal = 12.dp), contentAlignment = Alignment.Center) {
            val image = preview
            if (image == null) {
                if (message == null) CircularProgressIndicator()
                else androidx.compose.material3.Text(message!!, color = MaterialTheme.colorScheme.error)
            } else {
                val aspectRatio = image.width.toFloat() / image.height.toFloat()
                val maxWidthValue = maxWidth.value
                val maxHeightValue = maxHeight.value
                val displayWidth = if (maxWidthValue / maxHeightValue > aspectRatio) maxHeightValue * aspectRatio else maxWidthValue
                val displayHeight = displayWidth / aspectRatio
                Box(Modifier.size(displayWidth.dp, displayHeight.dp).background(Color(0xFF121923), RoundedCornerShape(12.dp))) {
                    androidx.compose.foundation.Image(
                        bitmap = image.asImageBitmap(),
                        contentDescription = "Scanned page preview",
                        modifier = Modifier.fillMaxSize(),
                        contentScale = androidx.compose.ui.layout.ContentScale.Fit,
                    )
                    Canvas(
                        Modifier
                            .fillMaxSize()
                            .pointerInput(image.width, image.height) {
                                var target = CropTarget.MOVE
                                detectDragGestures(
                                    onDragStart = { pointer ->
                                        val x = pointer.x / size.width
                                        val y = pointer.y / size.height
                                        target = nearestTarget(currentCrop, x, y)
                                    },
                                    onDrag = { change, amount ->
                                        change.consume()
                                        val activeCrop = currentCrop
                                        val dx = amount.x / size.width
                                        val dy = amount.y / size.height
                                        crop = when (target) {
                                            CropTarget.TOP_LEFT -> Rect(
                                                (activeCrop.left + dx).coerceIn(0f, activeCrop.right - MIN_CROP),
                                                (activeCrop.top + dy).coerceIn(0f, activeCrop.bottom - MIN_CROP), activeCrop.right, activeCrop.bottom,
                                            )
                                            CropTarget.TOP_RIGHT -> Rect(
                                                activeCrop.left,
                                                (activeCrop.top + dy).coerceIn(0f, activeCrop.bottom - MIN_CROP),
                                                (activeCrop.right + dx).coerceIn(activeCrop.left + MIN_CROP, 1f), activeCrop.bottom,
                                            )
                                            CropTarget.BOTTOM_LEFT -> Rect(
                                                (activeCrop.left + dx).coerceIn(0f, activeCrop.right - MIN_CROP), activeCrop.top, activeCrop.right,
                                                (activeCrop.bottom + dy).coerceIn(activeCrop.top + MIN_CROP, 1f),
                                            )
                                            CropTarget.BOTTOM_RIGHT -> Rect(
                                                activeCrop.left, activeCrop.top,
                                                (activeCrop.right + dx).coerceIn(activeCrop.left + MIN_CROP, 1f),
                                                (activeCrop.bottom + dy).coerceIn(activeCrop.top + MIN_CROP, 1f),
                                            )
                                            CropTarget.MOVE -> {
                                                val width = activeCrop.width
                                                val height = activeCrop.height
                                                val left = (activeCrop.left + dx).coerceIn(0f, 1f - width)
                                                val top = (activeCrop.top + dy).coerceIn(0f, 1f - height)
                                                Rect(left, top, left + width, top + height)
                                            }
                                        }
                                    },
                                )
                            },
                    ) {
                        val left = crop.left * size.width
                        val top = crop.top * size.height
                        val right = crop.right * size.width
                        val bottom = crop.bottom * size.height
                        val shade = Color.Black.copy(alpha = 0.48f)
                        drawRect(shade, topLeft = Offset.Zero, size = androidx.compose.ui.geometry.Size(size.width, top))
                        drawRect(shade, topLeft = Offset(0f, bottom), size = androidx.compose.ui.geometry.Size(size.width, size.height - bottom))
                        drawRect(shade, topLeft = Offset(0f, top), size = androidx.compose.ui.geometry.Size(left, bottom - top))
                        drawRect(shade, topLeft = Offset(right, top), size = androidx.compose.ui.geometry.Size(size.width - right, bottom - top))
                        drawRect(Color.White, topLeft = Offset(left, top), size = androidx.compose.ui.geometry.Size(right - left, bottom - top), style = Stroke(2.dp.toPx()))
                        val handle = 9.dp.toPx()
                        listOf(Offset(left, top), Offset(right, top), Offset(left, bottom), Offset(right, bottom)).forEach { point ->
                            drawCircle(Color.White, handle / 2f, point)
                        }
                    }
                }
            }
        }

        Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("FILTER", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall, letterSpacing = 1.2.sp)
                Spacer(Modifier.weight(1f))
                Text(filter.label, color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelMedium)
            }
            Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                ScanFilter.entries.forEach { option ->
                    FilterChip(selected = filter == option, onClick = { filter = option }, label = { Text(option.label) })
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Light", modifier = Modifier.width(56.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
                androidx.compose.material3.Slider(value = brightness, onValueChange = { brightness = it }, valueRange = -0.20f..0.20f, modifier = Modifier.weight(1f))
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Contrast", modifier = Modifier.width(56.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
                androidx.compose.material3.Slider(value = contrast, onValueChange = { contrast = it }, valueRange = 0.65f..1.55f, modifier = Modifier.weight(1f))
            }
            if (message != null) Text(message!!, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
            Row(horizontalArrangement = Arrangement.spacedBy(9.dp), modifier = Modifier.fillMaxWidth()) {
                if (mode == "scan") {
                    Button(
                        onClick = {
                            processAndDeliver(
                                deliver = { path -> onAddPage(path); null },
                                afterSave = { onPageAdded() },
                            )
                        },
                        enabled = preview != null && !working,
                        modifier = Modifier.weight(1f),
                    ) {
                        Icon(Icons.Default.Check, null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(if (working) "Saving…" else "Add page to scan")
                    }
                } else {
                    OutlinedButton(
                        onClick = { processAndDeliver(onSaveImage) { id -> id?.let(onSaved) } },
                        enabled = preview != null && !working,
                        modifier = Modifier.weight(1f),
                    ) { Text("Save image") }
                    Button(
                        onClick = { processAndDeliver(onCreatePdf) { id -> id?.let(onSaved) } },
                        enabled = preview != null && !working,
                        modifier = Modifier.weight(1f),
                    ) {
                        Icon(Icons.Default.PictureAsPdf, null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(5.dp))
                        Text(if (working) "Working…" else "Create PDF")
                    }
                }
            }
        }
    }
}

private enum class CropTarget { TOP_LEFT, TOP_RIGHT, BOTTOM_LEFT, BOTTOM_RIGHT, MOVE }
private const val MIN_CROP = 0.12f

private fun nearestTarget(rect: Rect, x: Float, y: Float): CropTarget {
    val nearLeft = abs(x - rect.left) < 0.11f
    val nearRight = abs(x - rect.right) < 0.11f
    val nearTop = abs(y - rect.top) < 0.11f
    val nearBottom = abs(y - rect.bottom) < 0.11f
    return when {
        nearLeft && nearTop -> CropTarget.TOP_LEFT
        nearRight && nearTop -> CropTarget.TOP_RIGHT
        nearLeft && nearBottom -> CropTarget.BOTTOM_LEFT
        nearRight && nearBottom -> CropTarget.BOTTOM_RIGHT
        else -> CropTarget.MOVE
    }
}
