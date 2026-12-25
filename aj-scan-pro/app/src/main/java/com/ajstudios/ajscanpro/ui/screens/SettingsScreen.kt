package com.ajstudios.ajscanpro.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.DeleteSweep
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Palette
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.ajstudios.ajscanpro.data.DocumentRepository
import com.ajstudios.ajscanpro.data.SettingsStore
import com.ajstudios.ajscanpro.ui.components.formatBytes
import kotlinx.coroutines.launch

@Composable
fun SettingsScreen(
    repository: DocumentRepository,
    themeMode: String,
    onThemeChange: (String) -> Unit,
    onOpenVault: () -> Unit,
    preservedTemporaryFiles: Set<String>,
) {
    val documents by repository.documents.collectAsState(initial = emptyList())
    val scope = rememberCoroutineScope()
    var storageBytes by remember { mutableStateOf(0L) }
    var clearConfirm by remember { mutableStateOf(false) }
    var info by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) { storageBytes = repository.storageBytes() }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp)) {
        Spacer(Modifier.height(22.dp))
        Text("Settings", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        Text("Designed for local control.", color = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.height(18.dp))
        SettingsCard(title = "Appearance", icon = Icons.Default.Palette) {
            Text("Theme", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 8.dp)) {
                listOf(SettingsStore.THEME_DARK to "Dark", SettingsStore.THEME_LIGHT to "Light", SettingsStore.THEME_SYSTEM to "System").forEach { (mode, label) ->
                    FilterChip(selected = themeMode == mode, onClick = { onThemeChange(mode) }, label = { Text(label) })
                }
            }
        }
        SettingsCard(title = "Offline recognition", icon = Icons.Default.Shield) {
            Text("English / Latin OCR is bundled with the app and runs on-device. No account or network is required for OCR.", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            Text("Additional language packs are not included in this build.", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 6.dp))
        }
        SettingsCard(title = "Private vault", icon = Icons.Default.Lock) {
            Text("PIN gate · AES-GCM files · Android Keystore key", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            OutlinedButton(onClick = onOpenVault, modifier = Modifier.padding(top = 8.dp)) { Text("Open vault settings") }
        }
        SettingsCard(title = "Storage", icon = Icons.Default.DeleteSweep) {
            Text("${documents.size} visible documents · ${formatBytes(storageBytes)} used in documents and vault", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            Text("Library storage is app-private. Use Export copy to choose an external folder with Android's file picker.", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 5.dp))
            OutlinedButton(onClick = { clearConfirm = true }, modifier = Modifier.padding(top = 8.dp)) { Text("Clear temporary files") }
        }
        SettingsCard(title = "Privacy & app info", icon = Icons.Default.Shield) {
            Text("AJ SCAN PRO does not request internet access. Camera access is requested only for scanning. Imported files use Android's system picker; the app copies supported files into its private local library.", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            Text("AJ STUDIOS · AJ SCAN PRO · Your Documents. Your Control.", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(top = 9.dp))
            Text("Build 0.1.0 · Android 8.0+ · source-first milestone", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(top = 4.dp))
        }
    }

    if (clearConfirm) {
        AlertDialog(
            onDismissRequest = { clearConfirm = false },
            title = { Text("Clear temporary files?") },
            text = { Text("Only temporary scan/import working files will be removed. Saved documents, vault items and pages waiting in the current scan session are preserved.") },
            confirmButton = {
                TextButton(onClick = {
                    clearConfirm = false
                    scope.launch {
                        val bytes = repository.clearTemporaryFiles(preservedTemporaryFiles)
                        storageBytes = repository.storageBytes()
                        info = "Removed ${formatBytes(bytes)} of temporary files."
                    }
                }) { Text("Clear temporary files") }
            },
            dismissButton = { TextButton(onClick = { clearConfirm = false }) { Text("Cancel") } },
        )
    }
    if (info != null) {
        AlertDialog(onDismissRequest = { info = null }, title = { Text("Storage cleaned") }, text = { Text(info!!) }, confirmButton = { TextButton(onClick = { info = null }) { Text("Done") } })
    }
}

@Composable
private fun SettingsCard(title: String, icon: androidx.compose.ui.graphics.vector.ImageVector, content: @Composable () -> Unit) {
    Card(
        modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f)),
    ) {
        Column(Modifier.padding(15.dp)) {
            Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                Icon(icon, null, tint = MaterialTheme.colorScheme.primary)
                Text(title, modifier = Modifier.padding(start = 9.dp), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(8.dp))
            content()
        }
    }
}
