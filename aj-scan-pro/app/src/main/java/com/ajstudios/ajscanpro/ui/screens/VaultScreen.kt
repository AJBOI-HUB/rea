package com.ajstudios.ajscanpro.ui.screens

import android.app.Activity
import android.view.WindowManager
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.LockOpen
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.VpnKey
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ajstudios.ajscanpro.data.DocumentEntity
import com.ajstudios.ajscanpro.data.DocumentRepository
import com.ajstudios.ajscanpro.data.VaultItemEntity
import com.ajstudios.ajscanpro.security.VaultManager
import com.ajstudios.ajscanpro.ui.components.formatBytes
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun VaultScreen(repository: DocumentRepository, vaultManager: VaultManager) {
    val documents by repository.documents.collectAsState(initial = emptyList())
    val items by repository.vaultItems.collectAsState(initial = emptyList())
    val scope = rememberCoroutineScope()
    var pin by remember { mutableStateOf("") }
    var confirmPin by remember { mutableStateOf("") }
    var newPin by remember { mutableStateOf("") }
    var unlocked by remember { mutableStateOf(false) }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var movingDocument by remember { mutableStateOf<DocumentEntity?>(null) }
    var deletingItem by remember { mutableStateOf<VaultItemEntity?>(null) }
    var showChangePin by remember { mutableStateOf(false) }
    var showReset by remember { mutableStateOf(false) }
    val activityWindow = (LocalContext.current as? Activity)?.window
    DisposableEffect(unlocked, activityWindow) {
        if (unlocked) activityWindow?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        else activityWindow?.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
        onDispose { activityWindow?.clearFlags(WindowManager.LayoutParams.FLAG_SECURE) }
    }

    LaunchedEffect(unlocked) {
        if (unlocked) {
            delay(VAULT_LOCK_TIMEOUT_MS)
            unlocked = false
            pin = ""
        }
    }

    fun runVaultTask(task: suspend () -> Unit) {
        if (loading) return
        loading = true
        error = null
        scope.launch {
            try {
                task()
            } catch (failure: Throwable) {
                error = failure.message ?: "The vault operation failed."
            } finally {
                loading = false
            }
        }
    }

    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 20.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("Private vault", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                Text("Encrypted local storage · no cloud", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            }
            Icon(Icons.Default.Security, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(30.dp))
        }
        if (!vaultManager.hasPin) {
            Column(Modifier.weight(1f).fillMaxWidth().padding(horizontal = 22.dp), verticalArrangement = Arrangement.Center) {
                Icon(Icons.Default.Lock, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(44.dp))
                Spacer(Modifier.height(12.dp))
                Text("Set up your vault", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(6.dp))
                Text("Choose a 6–12 digit PIN. Files are encrypted with an AES-GCM key protected by Android Keystore. The PIN verifier is salted and hashed, never saved as plaintext.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(16.dp))
                PinField(pin, "Create PIN") { pin = it }
                Spacer(Modifier.height(8.dp))
                PinField(confirmPin, "Confirm PIN") { confirmPin = it }
                if (error != null) Text(error!!, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 8.dp))
                Button(
                    onClick = {
                        if (pin.length !in 6..12 || pin.any { !it.isDigit() }) error = "Enter a 6–12 digit PIN."
                        else if (pin != confirmPin) error = "The PINs do not match."
                        else runVaultTask { withContext(Dispatchers.IO) { vaultManager.setPin(pin) }; unlocked = true; pin = ""; confirmPin = "" }
                    },
                    enabled = !loading,
                    modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                ) { Text(if (loading) "Setting up…" else "Create private vault") }
                RecoveryNote()
            }
        } else if (!unlocked) {
            Column(Modifier.weight(1f).fillMaxWidth().padding(horizontal = 22.dp), verticalArrangement = Arrangement.Center) {
                Icon(Icons.Default.Lock, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(44.dp))
                Spacer(Modifier.height(12.dp))
                Text("Vault locked", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                Text("Enter your PIN to access encrypted files.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(16.dp))
                PinField(pin, "Vault PIN") { pin = it }
                if (error != null) Text(error!!, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 8.dp))
                Button(
                    onClick = {
                        if (pin.length !in 6..12) error = "Enter your 6–12 digit PIN."
                        else runVaultTask { val valid = withContext(Dispatchers.IO) { vaultManager.verifyPin(pin) }; if (valid) { unlocked = true; error = null } else error = "That PIN is not correct. Try again."; pin = "" }
                    },
                    enabled = !loading,
                    modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                ) {
                    if (loading) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp) else Icon(Icons.Default.LockOpen, null)
                    Text("  Unlock vault")
                }
                RecoveryNote()
            }
        } else {
            LazyColumn(Modifier.weight(1f).fillMaxWidth(), contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 18.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
                item {
                    Card(shape = RoundedCornerShape(18.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.12f))) {
                        Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.LockOpen, null, tint = MaterialTheme.colorScheme.primary)
                            Text("Unlocked for up to 5 minutes. Moving a document removes its unencrypted app copy only after encryption succeeds.", modifier = Modifier.padding(start = 10.dp), style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
                item {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Text("ENCRYPTED FILES · ${items.size}", modifier = Modifier.weight(1f), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelMedium, letterSpacing = 1.sp)
                        TextButton(onClick = { unlocked = false }) { Icon(Icons.Default.Lock, null); Text(" Lock") }
                    }
                }
                if (items.isEmpty()) item { EmptyVaultCard() }
                items(items, key = { it.id }) { item -> VaultItemRow(item, vaultManager, onRestore = { runVaultTask { repository.restoreFromVault(item.id) } }, onDelete = { deletingItem = item }) }
                item {
                    Spacer(Modifier.height(3.dp))
                    Text("MOVE A DOCUMENT INTO THE VAULT", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelMedium, letterSpacing = 1.sp)
                }
                val available = documents
                if (available.isEmpty()) item { Text("No documents outside the vault.", color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(8.dp)) }
                items(available, key = { "move-${it.id}" }) { document ->
                    Card(shape = RoundedCornerShape(16.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.56f))) {
                        Row(Modifier.fillMaxWidth().padding(horizontal = 13.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(document.title, maxLines = 1, fontWeight = FontWeight.SemiBold)
                                Text("${document.type.uppercase()} · ${formatBytes(document.sizeBytes)}", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
                            }
                            OutlinedButton(onClick = { movingDocument = document }) { Text("Move") }
                        }
                    }
                }
                item {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { newPin = ""; showChangePin = true }, modifier = Modifier.weight(1f)) { Icon(Icons.Default.VpnKey, null); Text(" PIN") }
                        OutlinedButton(onClick = { showReset = true }, modifier = Modifier.weight(1f)) { Text("Reset vault") }
                    }
                }
                if (error != null) item { Text(error!!, color = MaterialTheme.colorScheme.error) }
                item { RecoveryNote() }
            }
        }
    }

    movingDocument?.let { document ->
        AlertDialog(
            onDismissRequest = { movingDocument = null },
            title = { Text("Move to private vault?") },
            text = { Text("${document.title} will be AES-GCM encrypted in app-private storage. The normal app copy is deleted only after the encrypted copy is written successfully. This move cannot be undone without your PIN and this app installation.") },
            confirmButton = { TextButton(onClick = { movingDocument = null; runVaultTask { repository.moveToVault(document.id) } }) { Text("Encrypt and move") } },
            dismissButton = { TextButton(onClick = { movingDocument = null }) { Text("Cancel") } },
        )
    }
    deletingItem?.let { item ->
        AlertDialog(
            onDismissRequest = { deletingItem = null },
            title = { Text("Delete encrypted item?") },
            text = { Text("This permanently deletes this encrypted vault item.") },
            confirmButton = { TextButton(onClick = { deletingItem = null; runVaultTask { repository.deleteVaultItem(item.id) } }) { Text("Delete", color = MaterialTheme.colorScheme.error) } },
            dismissButton = { TextButton(onClick = { deletingItem = null }) { Text("Cancel") } },
        )
    }
    if (showChangePin) {
        AlertDialog(
            onDismissRequest = { showChangePin = false },
            title = { Text("Change vault PIN") },
            text = { PinField(newPin, "New 6–12 digit PIN") { newPin = it } },
            confirmButton = { TextButton(onClick = { showChangePin = false; runVaultTask { withContext(Dispatchers.IO) { vaultManager.setPin(newPin) }; newPin = "" } }) { Text("Update") } },
            dismissButton = { TextButton(onClick = { showChangePin = false }) { Text("Cancel") } },
        )
    }
    if (showReset) {
        AlertDialog(
            onDismissRequest = { showReset = false },
            title = { Text("Permanently reset vault?") },
            text = { Text("All encrypted vault files and the Keystore key will be deleted. The contents cannot be recovered after this action.") },
            confirmButton = { TextButton(onClick = { showReset = false; runVaultTask { repository.clearVaultAndResetKey(); unlocked = false; pin = "" } }) { Text("Delete vault", color = MaterialTheme.colorScheme.error) } },
            dismissButton = { TextButton(onClick = { showReset = false }) { Text("Keep vault") } },
        )
    }
}

@Composable
private fun PinField(value: String, label: String, onChange: (String) -> Unit) {
    OutlinedTextField(
        value = value,
        onValueChange = { onChange(it.filter(Char::isDigit).take(12)) },
        modifier = Modifier.fillMaxWidth(),
        label = { Text(label) },
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
        visualTransformation = androidx.compose.ui.text.input.PasswordVisualTransformation(),
    )
}

@Composable
private fun VaultItemRow(item: VaultItemEntity, vaultManager: VaultManager, onRestore: () -> Unit, onDelete: () -> Unit) {
    var displayName by remember(item.id) { mutableStateOf("Encrypted document") }
    LaunchedEffect(item.id, item.encryptedName) {
        displayName = withContext(Dispatchers.IO) {
            runCatching { vaultManager.decryptMetadata(item.encryptedName) }.getOrDefault("Encrypted document")
        }
    }
    Card(shape = RoundedCornerShape(16.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.56f))) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 13.dp, vertical = 11.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(displayName, maxLines = 1, fontWeight = FontWeight.SemiBold)
                Text("Encrypted · ${formatBytes(item.originalSize)}", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
            }
            TextButton(onClick = onRestore) { Text("Restore") }
            TextButton(onClick = onDelete) { Text("Delete", color = MaterialTheme.colorScheme.error) }
        }
    }
}

@Composable
private fun EmptyVaultCard() {
    Card(shape = RoundedCornerShape(18.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.42f))) {
        Text("Your vault is empty. Move a document below to encrypt it.", modifier = Modifier.padding(16.dp), color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun RecoveryNote() {
    Card(shape = RoundedCornerShape(18.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.42f))) {
        Text(
            "Recovery note: there is no cloud or backdoor reset. If you forget your PIN or uninstall/clear app data, vault files may be permanently inaccessible. Export important items before changing devices.",
            modifier = Modifier.padding(14.dp),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall,
        )
    }
}

private const val VAULT_LOCK_TIMEOUT_MS = 5L * 60L * 1000L
