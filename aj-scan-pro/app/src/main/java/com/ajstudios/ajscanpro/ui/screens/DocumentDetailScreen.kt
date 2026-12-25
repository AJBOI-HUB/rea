package com.ajstudios.ajscanpro.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.IosShare
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.TextSnippet
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ajstudios.ajscanpro.data.DocumentEntity
import com.ajstudios.ajscanpro.data.DocumentRepository
import com.ajstudios.ajscanpro.domain.OcrEngine
import com.ajstudios.ajscanpro.ui.components.DocumentThumbnail
import com.ajstudios.ajscanpro.ui.components.formatBytes
import com.ajstudios.ajscanpro.ui.components.formatDate
import kotlinx.coroutines.launch

@Composable
fun DocumentDetailScreen(
    documentId: String,
    repository: DocumentRepository,
    onBack: () -> Unit,
    onOpenPdf: (String) -> Unit,
    onShareFile: (DocumentEntity) -> Unit,
    onExportFile: (DocumentEntity) -> Unit,
    onExportText: (String, String) -> Unit,
    onDelete: () -> Unit,
) {
    val document by repository.observeDocument(documentId).collectAsState(initial = null)
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val ocrEngine = remember { OcrEngine(context) }
    var ocrText by remember(documentId) { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }
    var renameOpen by remember { mutableStateOf(false) }
    var categoryOpen by remember { mutableStateOf(false) }
    var deleteOpen by remember { mutableStateOf(false) }
    var renameText by remember { mutableStateOf("") }
    var categoryText by remember { mutableStateOf("") }
    var deleteConfirm by remember { mutableStateOf(false) }

    LaunchedEffect(document?.id, document?.updatedAt) {
        document?.let {
            ocrText = it.ocrText
            renameText = it.title
            categoryText = it.category
        }
    }

    fun runTask(action: suspend () -> Unit) {
        if (busy) return
        busy = true
        message = null
        scope.launch {
            try {
                action()
            } catch (failure: Throwable) {
                message = failure.message ?: "The operation could not be completed."
            } finally {
                busy = false
            }
        }
    }

    val current = document
    if (current == null) {
        Column(Modifier.fillMaxSize().padding(20.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
            CircularProgressIndicator()
            Text("Loading local document…", modifier = Modifier.padding(top = 12.dp), color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        return
    }

    Column(Modifier.fillMaxSize().padding(horizontal = 18.dp)) {
        Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) { Icon(Icons.Default.ArrowBack, "Back") }
            Column(Modifier.weight(1f)) {
                Text(current.title, maxLines = 1, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                Text("${current.type.uppercase()} · ${formatBytes(current.sizeBytes)}", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
            }
            IconButton(onClick = { runTask { repository.setFavorite(current.id, !current.isFavorite) } }) {
                Icon(if (current.isFavorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder, "Toggle favorite", tint = MaterialTheme.colorScheme.primary)
            }
            IconButton(onClick = { renameText = current.title; renameOpen = true }) { Icon(Icons.Default.Edit, "Rename") }
        }
        Column(Modifier.weight(1f).padding(bottom = 18.dp)) {
            Card(shape = RoundedCornerShape(22.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.54f))) {
                Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    DocumentThumbnail(current, repository, Modifier.size(90.dp))
                    Column(Modifier.weight(1f).padding(start = 14.dp)) {
                        Text("${current.type.uppercase()} DOCUMENT", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelSmall, letterSpacing = 1.sp)
                        Spacer(Modifier.height(5.dp))
                        Text("Added ${formatDate(current.createdAt)}", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                        Text("Category: ${current.category}", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                        Text("Private app storage", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
            Spacer(Modifier.height(12.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                if (current.type == DocumentRepository.TYPE_PDF) {
                    Button(onClick = { onOpenPdf(current.id) }, modifier = Modifier.weight(1f)) {
                        Icon(Icons.Default.PictureAsPdf, null, modifier = Modifier.size(18.dp))
                        Text("  Read PDF")
                    }
                }
                OutlinedButton(onClick = { onShareFile(current) }, modifier = Modifier.weight(1f)) {
                    Icon(Icons.Default.IosShare, null, modifier = Modifier.size(18.dp))
                    Text("  Share")
                }
            }
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(onClick = { onExportFile(current) }, modifier = Modifier.weight(1f)) { Text("Export copy") }
                OutlinedButton(onClick = { categoryText = current.category; categoryOpen = true }, modifier = Modifier.weight(1f)) { Text("Category") }
            }
            Spacer(Modifier.height(18.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Recognized text", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Text("On-device OCR · editable and searchable", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
                }
                if (busy) CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp)
            }
            Spacer(Modifier.height(9.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                Button(
                    onClick = {
                        runTask {
                            val extracted = ocrEngine.recognizeFile(java.io.File(current.path), current.type == DocumentRepository.TYPE_PDF)
                            ocrText = extracted
                            repository.updateOcr(current.id, extracted)
                            message = if (extracted.isBlank()) "No printed text was detected. You can still enter text below." else "Offline OCR finished. Review and correct the result."
                        }
                    },
                    enabled = !busy,
                    modifier = Modifier.weight(1f),
                ) {
                    Icon(Icons.Default.TextSnippet, null, modifier = Modifier.size(18.dp))
                    Text("  Run offline OCR")
                }
                IconButton(onClick = { copyText(context, ocrText) }, enabled = ocrText.isNotBlank()) {
                    Icon(Icons.Default.ContentCopy, "Copy recognized text")
                }
                IconButton(onClick = { shareText(context, ocrText) }, enabled = ocrText.isNotBlank()) {
                    Icon(Icons.Default.Share, "Share recognized text")
                }
                IconButton(onClick = { onExportText(ocrText, "${current.title}.txt") }, enabled = ocrText.isNotBlank()) {
                    Icon(Icons.Default.IosShare, "Export text")
                }
            }
            OutlinedTextField(
                value = ocrText,
                onValueChange = { ocrText = it },
                modifier = Modifier.fillMaxWidth().weight(1f),
                placeholder = { Text("Run OCR or type/correct extracted text here…") },
                shape = RoundedCornerShape(18.dp),
            )
            if (message != null) Text(message!!, color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 5.dp))
            Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                OutlinedButton(onClick = { deleteOpen = true }) {
                    Icon(Icons.Default.DeleteOutline, null, tint = MaterialTheme.colorScheme.error)
                    Text("  Delete file", color = MaterialTheme.colorScheme.error)
                }
                Button(onClick = { runTask { repository.updateOcr(current.id, ocrText) } }, enabled = !busy) { Text("Save text edits") }
            }
        }
    }

    if (renameOpen) {
        AlertDialog(
            onDismissRequest = { renameOpen = false },
            title = { Text("Rename document") },
            text = { OutlinedTextField(value = renameText, onValueChange = { renameText = it }, singleLine = true, label = { Text("Name") }) },
            confirmButton = { TextButton(onClick = { renameOpen = false; runTask { repository.rename(current.id, renameText) } }) { Text("Save") } },
            dismissButton = { TextButton(onClick = { renameOpen = false }) { Text("Cancel") } },
        )
    }
    if (categoryOpen) {
        AlertDialog(
            onDismissRequest = { categoryOpen = false },
            title = { Text("Document category") },
            text = {
                Column {
                    listOf("Unfiled", "Personal", "Work", "Receipts", "Education").forEach { category ->
                        TextButton(onClick = { categoryText = category }) { Text(if (categoryText == category) "✓  $category" else category) }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { categoryOpen = false; runTask { repository.setCategory(current.id, categoryText) } }) { Text("Apply") } },
            dismissButton = { TextButton(onClick = { categoryOpen = false }) { Text("Cancel") } },
        )
    }
    if (deleteOpen) {
        AlertDialog(
            onDismissRequest = { deleteOpen = false },
            title = { Text("Delete ${current.title}?") },
            text = { Text("This removes the local document file and its recognized text. This action cannot be undone.") },
            confirmButton = { TextButton(onClick = { deleteOpen = false; deleteConfirm = true }) { Text("Delete", color = MaterialTheme.colorScheme.error) } },
            dismissButton = { TextButton(onClick = { deleteOpen = false }) { Text("Keep file") } },
        )
    }
    if (deleteConfirm) {
        LaunchedEffect(deleteConfirm) {
            runCatching { repository.deleteDocument(current.id) }
                .onSuccess { onDelete() }
                .onFailure { message = it.message ?: "The document could not be deleted." }
            deleteConfirm = false
        }
    }
}

private fun copyText(context: Context, text: String) {
    val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    clipboard.setPrimaryClip(ClipData.newPlainText("AJ SCAN PRO OCR", text))
}

private fun shareText(context: Context, text: String) {
    val intent = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_TEXT, text)
    }
    context.startActivity(Intent.createChooser(intent, "Share recognized text"))
}
