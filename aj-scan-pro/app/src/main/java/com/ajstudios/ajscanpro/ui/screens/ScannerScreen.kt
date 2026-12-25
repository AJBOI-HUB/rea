package com.ajstudios.ajscanpro.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import android.view.ViewGroup
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.view.LifecycleCameraController
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowDownward
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.FolderOpen
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import java.io.File
import java.util.UUID

@Composable
fun ScannerScreen(
    pendingPages: List<String>,
    onCapture: (String) -> Unit,
    onRemovePage: (Int) -> Unit,
    onMovePage: (Int, Int) -> Unit,
    onFinish: () -> Unit,
    onImport: () -> Unit,
    onClose: () -> Unit,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var hasPermission by remember {
        mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED)
    }
    var capturing by remember { mutableStateOf(false) }
    var cameraReady by remember { mutableStateOf(false) }
    var cameraError by remember { mutableStateOf<String?>(null) }
    val permissionRequest = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        hasPermission = granted
        if (!granted) cameraError = "Camera permission is required to scan. You can still import a file."
    }
    val controller = remember(context) {
        LifecycleCameraController(context).apply {
            cameraSelector = androidx.camera.core.CameraSelector.DEFAULT_BACK_CAMERA
            imageCaptureMode = ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY
        }
    }

    LaunchedEffect(hasPermission, controller, lifecycleOwner) {
        if (hasPermission) {
            runCatching { controller.bindToLifecycle(lifecycleOwner) }
                .onSuccess { cameraReady = true }
                .onFailure { cameraReady = false; cameraError = it.message ?: "Camera preview is not available on this device." }
        } else {
            cameraReady = false
        }
    }
    DisposableEffect(controller) {
        onDispose { controller.unbind() }
    }

    if (!hasPermission) {
        Column(
            Modifier.fillMaxSize().padding(26.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Icon(Icons.Default.CameraAlt, contentDescription = null, modifier = Modifier.size(52.dp), tint = MaterialTheme.colorScheme.primary)
            Spacer(Modifier.height(16.dp))
            Text("Camera access", style = MaterialTheme.typography.headlineSmall)
            Spacer(Modifier.height(8.dp))
            Text("AJ SCAN PRO uses the camera only when you start a scan. You can also import images or PDFs without granting camera access.", color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(18.dp))
            Button(onClick = { permissionRequest.launch(Manifest.permission.CAMERA) }) { Text("Allow camera") }
            OutlinedButton(onClick = onImport, modifier = Modifier.padding(top = 8.dp)) { Text("Import a file instead") }
            Text("${cameraError.orEmpty()}", color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 12.dp))
            TextButton(onClick = onClose, modifier = Modifier.padding(top = 8.dp))
        }
        return
    }

    Column(Modifier.fillMaxSize().background(Color.Black)) {
        Row(
            Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.background.copy(alpha = 0.98f)).padding(horizontal = 10.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = onClose) { Icon(Icons.Default.Close, "Close scanner") }
            Column(Modifier.weight(1f)) {
                Text("Document scanner", style = MaterialTheme.typography.titleMedium)
                Text("${pendingPages.size} ${if (pendingPages.size == 1) "page ready" else "pages ready"}", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
            }
            IconButton(onClick = onImport) { Icon(Icons.Default.FolderOpen, "Import image") }
        }

        Box(Modifier.weight(1f).fillMaxWidth()) {
            AndroidView(
                modifier = Modifier.fillMaxSize(),
                factory = { viewContext ->
                    PreviewView(viewContext).apply {
                        layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                        scaleType = PreviewView.ScaleType.FILL_CENTER
                        implementationMode = PreviewView.ImplementationMode.PERFORMANCE
                        this.controller = controller
                    }
                },
            )
            Column(Modifier.align(Alignment.TopCenter).padding(top = 20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("Position the page inside the frame", color = Color.White, style = MaterialTheme.typography.bodyMedium)
                Text("Tap to capture · crop and enhance next", color = Color.White.copy(alpha = 0.72f), style = MaterialTheme.typography.labelSmall)
            }
            DocumentGuide(Modifier.align(Alignment.Center))
            if (cameraError != null) {
                Text(cameraError!!, Modifier.align(Alignment.BottomCenter).padding(16.dp), color = Color.White, style = MaterialTheme.typography.bodySmall)
            }
        }

        Column(
            Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.background).padding(horizontal = 16.dp, vertical = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            if (pendingPages.isNotEmpty()) {
                Text("PAGES · ${pendingPages.size}", modifier = Modifier.align(Alignment.Start), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall, letterSpacing = 1.2.sp)
                LazyRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.CenterVertically) {
                    itemsIndexed(pendingPages) { index, _ ->
                        Row(
                            Modifier.background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f), RoundedCornerShape(12.dp)).padding(start = 7.dp, end = 3.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text("${index + 1}", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelLarge)
                            IconButton(onClick = { onMovePage(index, index - 1) }, enabled = index > 0, modifier = Modifier.size(32.dp)) {
                                Icon(Icons.Default.ArrowUpward, "Move page up", modifier = Modifier.size(16.dp))
                            }
                            IconButton(onClick = { onMovePage(index, index + 1) }, enabled = index < pendingPages.lastIndex, modifier = Modifier.size(32.dp)) {
                                Icon(Icons.Default.ArrowDownward, "Move page down", modifier = Modifier.size(16.dp))
                            }
                            IconButton(onClick = { onRemovePage(index) }, modifier = Modifier.size(32.dp)) {
                                Icon(Icons.Default.DeleteOutline, "Delete page", tint = MaterialTheme.colorScheme.error, modifier = Modifier.size(16.dp))
                            }
                        }
                    }
                }
                Spacer(Modifier.height(8.dp))
            }
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                if (pendingPages.isNotEmpty()) {
                    Button(onClick = onFinish, shape = RoundedCornerShape(15.dp)) {
                        Icon(Icons.Default.PictureAsPdf, null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(7.dp))
                        Text("Create ${pendingPages.size}-page PDF")
                    }
                } else {
                    Text("Ready to scan", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                }
                IconButton(
                    onClick = {
                        if (capturing) return@IconButton
                        capturing = true
                        cameraError = null
                        val temporary = File(context.cacheDir, "ajscan-temp").apply { mkdirs() }
                        val output = File(temporary, "capture_${UUID.randomUUID()}.jpg")
                        val options = ImageCapture.OutputFileOptions.Builder(output).build()
                        controller.takePicture(options, ContextCompat.getMainExecutor(context), object : ImageCapture.OnImageSavedCallback {
                            override fun onImageSaved(result: ImageCapture.OutputFileResults) {
                                capturing = false
                                onCapture(output.absolutePath)
                            }

                            override fun onError(exception: ImageCaptureException) {
                                capturing = false
                                output.delete()
                                cameraError = exception.message ?: "The photo could not be captured. Try again."
                            }
                        })
                    },
                    enabled = cameraReady && !capturing,
                    modifier = Modifier.size(70.dp).background(
                        if (cameraReady) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline,
                        CircleShape,
                    ),
                ) {
                    if (capturing) {
                        CircularProgressIndicator(modifier = Modifier.size(28.dp), color = MaterialTheme.colorScheme.onPrimary, strokeWidth = 3.dp)
                    } else {
                        Icon(Icons.Default.CameraAlt, "Capture page", modifier = Modifier.size(30.dp), tint = MaterialTheme.colorScheme.onPrimary)
                    }
                }
            }
        }
    }
}

@Composable
private fun DocumentGuide(modifier: Modifier = Modifier) {
    Box(modifier.fillMaxWidth(0.78f).height(370.dp)) {
        val cornerColor = Color.White.copy(alpha = 0.75f)
        GuideCorner(Modifier.align(Alignment.TopStart), cornerColor, rotate = 0)
        GuideCorner(Modifier.align(Alignment.TopEnd), cornerColor, rotate = 90)
        GuideCorner(Modifier.align(Alignment.BottomEnd), cornerColor, rotate = 180)
        GuideCorner(Modifier.align(Alignment.BottomStart), cornerColor, rotate = 270)
    }
}

@Composable
private fun GuideCorner(modifier: Modifier, color: Color, rotate: Int) {
    androidx.compose.foundation.Canvas(modifier.size(34.dp)) {
        val stroke = 4.dp.toPx()
        val line = size.width * 0.75f
        val path = androidx.compose.ui.graphics.Path().apply {
            moveTo(0f, line)
            lineTo(0f, 0f)
            lineTo(line, 0f)
        }
        drawContext.transform.rotate(rotate.toFloat(), androidx.compose.ui.geometry.Offset(size.width / 2, size.height / 2))
        drawPath(path, color, style = androidx.compose.ui.graphics.drawscope.Stroke(stroke, cap = androidx.compose.ui.graphics.StrokeCap.Round))
    }
}

@Composable
private fun TextButton(onClick: () -> Unit, modifier: Modifier = Modifier) {
    androidx.compose.material3.TextButton(onClick = onClick, modifier = modifier) { Text("Back") }
}
