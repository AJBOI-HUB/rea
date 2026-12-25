package com.ajstudios.ajscanpro.ui.screens

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas as AndroidCanvas
import android.graphics.Color as AndroidColor
import android.graphics.Paint as AndroidPaint
import android.graphics.Path as AndroidPath
import android.graphics.PorterDuff
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Clear
import androidx.compose.material.icons.filled.Draw
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.ajstudios.ajscanpro.data.DocumentRepository
import com.ajstudios.ajscanpro.domain.SignaturePlacement
import java.io.File
import java.io.FileOutputStream
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun SignatureScreen(
    repository: DocumentRepository,
    onBack: () -> Unit,
    onSigned: (String) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val documents by repository.documents.collectAsState(initial = emptyList())
    val pdfs = documents.filter { it.type == DocumentRepository.TYPE_PDF }
    val strokes = remember { mutableStateListOf<List<Offset>>() }
    var selectedId by remember { mutableStateOf("") }
    var menuExpanded by remember { mutableStateOf(false) }
    var selectedPlacement by remember { mutableStateOf(SignaturePlacement.BOTTOM_RIGHT) }
    var scale by remember { mutableFloatStateOf(0.28f) }
    var saveReusable by remember { mutableStateOf(false) }
    var useSaved by remember { mutableStateOf(false) }
    var savedBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val savedFile = remember(context) { File(context.filesDir, "signatures/reusable_signature.png") }

    LaunchedEffect(pdfs) {
        if (selectedId.isBlank()) selectedId = pdfs.firstOrNull()?.id.orEmpty()
    }
    LaunchedEffect(savedFile.absolutePath) {
        savedBitmap = withContext(Dispatchers.IO) {
            if (savedFile.isFile) BitmapFactory.decodeFile(savedFile.absolutePath) else null
        }
    }
    DisposableEffect(savedBitmap) {
        val bitmap = savedBitmap
        onDispose { bitmap?.recycle() }
    }

    val selectedDocument = pdfs.firstOrNull { it.id == selectedId }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 18.dp)) {
        Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) { Icon(Icons.Default.ArrowBack, "Back") }
            Column {
                Text("Signature studio", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                Text("Draw once · export a signed copy", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
            }
        }
        Spacer(Modifier.height(10.dp))
        Card(shape = RoundedCornerShape(20.dp), colors = CardDefaults.cardColors(containerColor = Color.White)) {
            Box(Modifier.fillMaxWidth().height(190.dp).padding(10.dp)) {
                if (useSaved && savedBitmap != null) {
                    androidx.compose.foundation.Image(
                        bitmap = savedBitmap!!.asImageBitmap(),
                        contentDescription = "Saved signature preview",
                        modifier = Modifier.fillMaxSize(),
                        contentScale = androidx.compose.ui.layout.ContentScale.Fit,
                    )
                } else {
                    Canvas(
                        Modifier
                            .fillMaxSize()
                            .pointerInput(Unit) {
                                detectDragGestures(
                                    onDragStart = { point ->
                                        useSaved = false
                                        strokes.add(listOf(Offset(point.x / size.width, point.y / size.height)))
                                    },
                                    onDrag = { change, _ ->
                                        change.consume()
                                        if (strokes.isNotEmpty()) {
                                            val point = Offset(change.position.x / size.width, change.position.y / size.height)
                                            val last = strokes.last()
                                            strokes[strokes.lastIndex] = last + point
                                        }
                                    },
                                )
                            },
                    ) {
                        strokes.forEach { points ->
                            if (points.isNotEmpty()) {
                                val path = Path().apply {
                                    moveTo(points.first().x * size.width, points.first().y * size.height)
                                    points.drop(1).forEach { lineTo(it.x * size.width, it.y * size.height) }
                                }
                                drawPath(path, Color(0xFF0D2845), style = Stroke(width = 3.5.dp.toPx(), cap = StrokeCap.Round))
                            }
                        }
                    }
                }
                if (!useSaved && strokes.isEmpty()) {
                    Text("Sign here", modifier = Modifier.align(Alignment.Center), color = Color(0xFF9BAEC3), style = MaterialTheme.typography.titleMedium)
                }
            }
        }
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Default.Draw, null, tint = MaterialTheme.colorScheme.primary)
            Text("Finger-drawn signature", modifier = Modifier.weight(1f), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            IconButton(onClick = { strokes.clear(); useSaved = false }) { Icon(Icons.Default.Clear, "Clear signature") }
            if (savedBitmap != null) {
                OutlinedButton(onClick = { useSaved = true; strokes.clear() }) { Text("Use saved") }
                androidx.compose.material3.TextButton(onClick = {
                    savedFile.delete()
                    savedBitmap = null
                    useSaved = false
                }) { Text("Delete saved") }
            }
        }
        Spacer(Modifier.height(12.dp))
        Text("SIGNATURE SIZE", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
        Slider(value = scale, onValueChange = { scale = it }, valueRange = 0.15f..0.42f)
        Text("Placement on last page", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
        Row(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
            listOf(
                SignaturePlacement.BOTTOM_LEFT to "Left",
                SignaturePlacement.BOTTOM_CENTER to "Center",
                SignaturePlacement.BOTTOM_RIGHT to "Right",
            ).forEach { (placement, label) ->
                FilterChip(selected = selectedPlacement == placement, onClick = { selectedPlacement = placement }, label = { Text(label) })
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Save a reusable local signature", modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodySmall)
            Switch(checked = saveReusable, onCheckedChange = { saveReusable = it })
        }
        Spacer(Modifier.height(4.dp))
        Text("Choose a local PDF", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
        Box {
            OutlinedButton(onClick = { menuExpanded = true }, modifier = Modifier.fillMaxWidth()) {
                Text(selectedDocument?.title ?: if (pdfs.isEmpty()) "No PDFs in your library" else "Select PDF")
            }
            DropdownMenu(expanded = menuExpanded, onDismissRequest = { menuExpanded = false }) {
                pdfs.forEach { document ->
                    DropdownMenuItem(text = { Text(document.title) }, onClick = { selectedId = document.id; menuExpanded = false })
                }
            }
        }
        if (error != null) Text(error!!, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 7.dp))
        Spacer(Modifier.height(10.dp))
        Button(
            onClick = {
                val sourceSignature = if (useSaved) savedBitmap else null
                if (sourceSignature == null && strokes.isEmpty()) {
                    error = "Draw or choose a saved signature first."
                } else if (selectedDocument == null) {
                    error = "Import or create a PDF before signing."
                } else {
                    busy = true
                    error = null
                    scope.launch {
                        var generated: Bitmap? = null
                        try {
                            val signature = sourceSignature ?: strokesToBitmap(strokes.toList(), 1200, 420).also { generated = it }
                            if (saveReusable && !useSaved) {
                                withContext(Dispatchers.IO) {
                                    savedFile.parentFile?.mkdirs()
                                    FileOutputStream(savedFile).use { output ->
                                        check(signature.compress(Bitmap.CompressFormat.PNG, 100, output)) { "The signature could not be saved." }
                                    }
                                }
                            }
                            val signed = repository.signPdf(selectedDocument.id, signature, scale, selectedPlacement)
                            onSigned(signed.id)
                        } catch (failure: Throwable) {
                            error = failure.message ?: "The signed PDF could not be created."
                        } finally {
                            generated?.recycle()
                            busy = false
                        }
                    }
                }
            },
            enabled = !busy,
            modifier = Modifier.fillMaxWidth(),
        ) {
            if (busy) androidx.compose.material3.CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
            else Text("Create signed PDF copy")
        }
        Text("The original PDF is left unchanged. Pages are re-rendered for signature export; this may reduce vector/text editability.", modifier = Modifier.padding(top = 8.dp, bottom = 18.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
    }
}

private fun strokesToBitmap(strokes: List<List<Offset>>, width: Int, height: Int): Bitmap {
    val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    bitmap.eraseColor(AndroidColor.TRANSPARENT)
    val canvas = AndroidCanvas(bitmap)
    canvas.drawColor(AndroidColor.TRANSPARENT, PorterDuff.Mode.CLEAR)
    val paint = AndroidPaint(AndroidPaint.ANTI_ALIAS_FLAG).apply {
        color = AndroidColor.rgb(13, 40, 69)
        style = AndroidPaint.Style.STROKE
        strokeWidth = 13f
        strokeCap = AndroidPaint.Cap.ROUND
        strokeJoin = AndroidPaint.Join.ROUND
    }
    strokes.forEach { points ->
        if (points.isNotEmpty()) {
            val path = AndroidPath().apply {
                moveTo(points.first().x * width, points.first().y * height)
                points.drop(1).forEach { lineTo(it.x * width, it.y * height) }
            }
            canvas.drawPath(path, paint)
        }
    }
    return bitmap
}
