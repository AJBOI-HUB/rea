package com.ajstudios.ajscanpro.ui.screens

import android.graphics.Bitmap
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Nightlight
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.ajstudios.ajscanpro.domain.PdfEngine
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun PdfViewerScreen(path: String, title: String, onBack: () -> Unit) {
    var pageCount by remember(path) { mutableIntStateOf(0) }
    var error by remember(path) { mutableStateOf<String?>(null) }
    var pageInput by remember(path) { mutableStateOf("1") }
    var nightMode by remember(path) { mutableStateOf(false) }
    val listState = rememberLazyListState()
    val scope = rememberCoroutineScope()

    LaunchedEffect(path) {
        runCatching { withContext(Dispatchers.IO) { PdfEngine.pageCount(path) } }
            .onSuccess { pageCount = it }
            .onFailure { error = it.message ?: "This PDF could not be opened." }
    }

    Column(Modifier.fillMaxSize().background(if (nightMode) Color(0xFF070B11) else MaterialTheme.colorScheme.background)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) { Icon(Icons.Default.ArrowBack, "Back") }
            Column(Modifier.weight(1f)) {
                Text(title, maxLines = 1, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                Text(if (pageCount > 0) "$pageCount pages · local viewer" else "Opening local PDF…", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
            }
            IconButton(onClick = { nightMode = !nightMode }) {
                Icon(Icons.Default.Nightlight, if (nightMode) "Exit night reading" else "Night reading", tint = if (nightMode) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        if (pageCount > 0) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(value = pageInput, onValueChange = { pageInput = it.filter(Char::isDigit).take(5) }, label = { Text("Go to page") }, singleLine = true, modifier = Modifier.weight(1f))
                TextButton(onClick = {
                    val target = pageInput.toIntOrNull()?.coerceIn(1, pageCount) ?: 1
                    scope.launch { listState.animateScrollToItem(target - 1) }
                }) {
                    Icon(Icons.Default.Search, null, modifier = Modifier.size(17.dp))
                    Text(" Go")
                }
            }
            LazyColumn(
                state = listState,
                modifier = Modifier.weight(1f).fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(12.dp),
                contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 12.dp, vertical = 12.dp),
            ) {
                items(pageCount, key = { it }) { pageIndex ->
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("PAGE ${pageIndex + 1} OF $pageCount", modifier = Modifier.padding(bottom = 6.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
                        PdfPagePreview(path, pageIndex, nightMode)
                    }
                }
            }
        } else if (error != null) {
            Column(Modifier.weight(1f).fillMaxWidth().padding(24.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                Text("PDF unavailable", style = MaterialTheme.typography.titleLarge)
                Text(error!!, modifier = Modifier.padding(top = 8.dp), color = MaterialTheme.colorScheme.error)
            }
        } else {
            Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        }
    }
}

@Composable
private fun PdfPagePreview(path: String, pageIndex: Int, nightMode: Boolean) {
    var bitmap by remember(path, pageIndex) { mutableStateOf<Bitmap?>(null) }
    var error by remember(path, pageIndex) { mutableStateOf(false) }
    LaunchedEffect(path, pageIndex) {
        runCatching { withContext(Dispatchers.IO) { PdfEngine.renderPage(path, pageIndex, 1250) } }
            .onSuccess { bitmap = it }
            .onFailure { error = true }
    }
    DisposableEffect(bitmap) {
        val current = bitmap
        onDispose { current?.recycle() }
    }
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(8.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
    ) {
        when {
            bitmap != null -> Image(
                bitmap = bitmap!!.asImageBitmap(),
                contentDescription = "PDF page ${pageIndex + 1}",
                modifier = Modifier.fillMaxWidth(),
                contentScale = androidx.compose.ui.layout.ContentScale.FillWidth,
                colorFilter = if (nightMode) ColorFilter.colorMatrix(
                    ColorMatrix(floatArrayOf(-1f, 0f, 0f, 0f, 255f, 0f, -1f, 0f, 0f, 255f, 0f, 0f, -1f, 0f, 255f, 0f, 0f, 0f, 1f, 0f)),
                ) else null,
            )
            error -> Box(Modifier.fillMaxWidth().height(180.dp), contentAlignment = Alignment.Center) { Text("Page could not be rendered", color = Color.DarkGray) }
            else -> Box(Modifier.fillMaxWidth().height(260.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator(Modifier.size(24.dp)) }
        }
    }
}
