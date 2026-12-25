package com.ajstudios.ajscanpro.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.GridView
import androidx.compose.material.icons.filled.List
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Sort
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.ajstudios.ajscanpro.data.DocumentEntity
import com.ajstudios.ajscanpro.data.DocumentRepository
import com.ajstudios.ajscanpro.ui.components.DocumentRow
import com.ajstudios.ajscanpro.ui.components.DocumentThumbnail
import com.ajstudios.ajscanpro.ui.components.formatDate
import com.ajstudios.ajscanpro.ui.components.formatBytes

@Composable
fun DocumentsScreen(
    repository: DocumentRepository,
    initialQuery: String = "",
    onOpenDocument: (String) -> Unit,
    onImport: () -> Unit,
) {
    val documents by repository.documents.collectAsState(initial = emptyList())
    var query by remember(initialQuery) { mutableStateOf(initialQuery) }
    var category by remember { mutableStateOf("All") }
    var sort by remember { mutableStateOf("Recent") }
    var grid by remember { mutableStateOf(false) }
    var sortMenu by remember { mutableStateOf(false) }

    val filtered = remember(documents, query, category, sort) {
        val search = query.trim().lowercase()
        val selected = documents.filter { document ->
            val matchesText = search.isBlank() || document.title.lowercase().contains(search) || document.ocrText.lowercase().contains(search)
            val matchesCategory = when (category) {
                "Favorites" -> document.isFavorite
                "PDFs" -> document.type == DocumentRepository.TYPE_PDF
                "Images" -> document.type == DocumentRepository.TYPE_IMAGE
                else -> true
            }
            matchesText && matchesCategory
        }
        when (sort) {
            "Name" -> selected.sortedBy { it.title.lowercase() }
            "File size" -> selected.sortedByDescending(DocumentEntity::sizeBytes)
            "Type" -> selected.sortedWith(compareBy<DocumentEntity> { it.type }.thenBy { it.title.lowercase() })
            else -> selected.sortedByDescending(DocumentEntity::createdAt)
        }
    }

    Column(Modifier.fillMaxSize().padding(horizontal = 18.dp)) {
        Spacer(Modifier.height(20.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("Your library", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                Text("${filtered.size} ${if (filtered.size == 1) "document" else "documents"} · stored locally", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            }
            IconButton(onClick = onImport) {
                Icon(Icons.Default.Add, contentDescription = "Import document", tint = MaterialTheme.colorScheme.primary)
            }
            IconButton(onClick = { grid = !grid }) {
                Icon(if (grid) Icons.Default.List else Icons.Default.GridView, contentDescription = if (grid) "List view" else "Grid view")
            }
            IconButton(onClick = { sortMenu = true }) { Icon(Icons.Default.Sort, contentDescription = "Sort") }
            DropdownMenu(expanded = sortMenu, onDismissRequest = { sortMenu = false }) {
                listOf("Recent", "Name", "File size", "Type").forEach { option ->
                    DropdownMenuItem(text = { Text(option) }, onClick = { sort = option; sortMenu = false })
                }
            }
        }
        Spacer(Modifier.height(14.dp))
        OutlinedTextField(
            value = query,
            onValueChange = { query = it },
            modifier = Modifier.fillMaxWidth(),
            leadingIcon = { Icon(Icons.Default.Search, null) },
            placeholder = { Text("Search file names and OCR text") },
            singleLine = true,
            shape = RoundedCornerShape(17.dp),
        )
        Spacer(Modifier.height(12.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
            listOf("All", "Favorites", "PDFs", "Images").forEach { item ->
                FilterChip(selected = category == item, onClick = { category = item }, label = { Text(item) })
            }
        }
        Spacer(Modifier.height(8.dp))
        if (filtered.isEmpty()) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                Text(if (documents.isEmpty()) "No documents yet" else "No matches found", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                Spacer(Modifier.height(6.dp))
                Text(
                    if (documents.isEmpty()) "Scan a page or import a file to build your local library." else "Try a different name, OCR phrase or category.",
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        } else if (grid) {
            LazyVerticalGrid(
                modifier = Modifier.weight(1f),
                columns = GridCells.Fixed(2),
                contentPadding = PaddingValues(bottom = 20.dp, top = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                items(filtered, key = { it.id }) { document ->
                    DocumentGridCard(document, repository) { onOpenDocument(document.id) }
                }
            }
        } else {
            LazyColumn(modifier = Modifier.weight(1f), contentPadding = PaddingValues(bottom = 20.dp, top = 6.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(filtered, key = { it.id }) { document ->
                    DocumentRow(document, repository, Modifier.fillMaxWidth()) { onOpenDocument(document.id) }
                }
            }
        }
    }
}

@Composable
private fun DocumentGridCard(document: DocumentEntity, repository: DocumentRepository, onClick: () -> Unit) {
    Card(
        onClick = onClick,
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.58f)),
    ) {
        Column(Modifier.padding(10.dp)) {
            DocumentThumbnail(document, repository, Modifier.fillMaxWidth().height(144.dp))
            Spacer(Modifier.height(9.dp))
            Text(document.title, maxLines = 1, overflow = TextOverflow.Ellipsis, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.titleSmall)
            Spacer(Modifier.height(3.dp))
            Text("${formatDate(document.createdAt)} · ${formatBytes(document.sizeBytes)}", maxLines = 1, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
        }
    }
}
