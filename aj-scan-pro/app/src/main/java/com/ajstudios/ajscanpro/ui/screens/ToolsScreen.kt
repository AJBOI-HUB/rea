package com.ajstudios.ajscanpro.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Draw
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.MergeType
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material.icons.filled.Splitscreen
import androidx.compose.material.icons.filled.TextFields
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

private data class ToolAction(val title: String, val description: String, val icon: ImageVector, val action: () -> Unit)

@Composable
fun ToolsScreen(
    onImagesToPdf: () -> Unit,
    onMergePdfs: () -> Unit,
    onExtractPages: () -> Unit,
    onPdfToImages: () -> Unit,
    onTextToPdf: () -> Unit,
    onSignature: () -> Unit,
    onDocuments: () -> Unit,
) {
    val tools = listOf(
        ToolAction("Images to PDF", "Combine photos into pages", Icons.Default.PictureAsPdf, onImagesToPdf),
        ToolAction("Merge PDFs", "Join selected local PDFs", Icons.Default.MergeType, onMergePdfs),
        ToolAction("Extract pages", "Export chosen page numbers", Icons.Default.Splitscreen, onExtractPages),
        ToolAction("PDF to images", "Render pages as JPG files", Icons.Default.Image, onPdfToImages),
        ToolAction("Text to PDF", "Typeset text into a document", Icons.Default.TextFields, onTextToPdf),
        ToolAction("Signature studio", "Draw and embed on the last page", Icons.Default.Draw, onSignature),
        ToolAction("Offline OCR", "Find and correct recognized text", Icons.Default.AutoAwesome, onDocuments),
    )
    Column(Modifier.fillMaxSize().padding(horizontal = 18.dp)) {
        Spacer(Modifier.height(22.dp))
        Text("Document tools", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(5.dp))
        Text("Useful workspaces, processed on this device.", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        Spacer(Modifier.height(18.dp))
        LazyVerticalGrid(
            modifier = Modifier.weight(1f),
            columns = GridCells.Fixed(2),
            contentPadding = PaddingValues(bottom = 20.dp),
            horizontalArrangement = Arrangement.spacedBy(11.dp),
            verticalArrangement = Arrangement.spacedBy(11.dp),
        ) {
            items(tools) { tool -> ToolCard(tool) }
        }
    }
}

@Composable
private fun ToolCard(tool: ToolAction) {
    Card(
        onClick = tool.action,
        modifier = Modifier.fillMaxWidth().height(144.dp),
        shape = RoundedCornerShape(22.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.64f)),
    ) {
        Column(Modifier.fillMaxSize().padding(15.dp), verticalArrangement = Arrangement.SpaceBetween) {
            Icon(tool.icon, contentDescription = null, modifier = Modifier.size(25.dp), tint = MaterialTheme.colorScheme.primary)
            Column {
                Text(tool.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(3.dp))
                Text(tool.description, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
fun TextToPdfScreen(onBack: () -> Unit, onCreate: (String, String) -> Unit) {
    var title by remember { mutableStateOf("Notes") }
    var text by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().padding(20.dp)) {
        androidx.compose.material3.TextButton(onClick = onBack) { Text("‹  Tools") }
        Spacer(Modifier.height(8.dp))
        Text("Text to PDF", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        Text("Text is laid out locally on A4 pages.", color = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.height(18.dp))
        androidx.compose.material3.OutlinedTextField(value = title, onValueChange = { title = it }, label = { Text("Document name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
        Spacer(Modifier.height(10.dp))
        androidx.compose.material3.OutlinedTextField(
            value = text,
            onValueChange = { text = it },
            label = { Text("Your text") },
            modifier = Modifier.fillMaxWidth().weight(1f),
            minLines = 8,
            shape = RoundedCornerShape(18.dp),
        )
        Spacer(Modifier.height(12.dp))
        androidx.compose.material3.Button(onClick = { onCreate(title, text) }, enabled = text.isNotBlank(), modifier = Modifier.fillMaxWidth()) {
            Text("Create PDF")
        }
    }
}
