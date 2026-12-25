package com.ajstudios.ajscanpro.ui

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.ActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.FileProvider
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.ajstudios.ajscanpro.data.DocumentEntity
import com.ajstudios.ajscanpro.data.DocumentRepository
import com.ajstudios.ajscanpro.data.SettingsStore
import com.ajstudios.ajscanpro.security.VaultManager
import com.ajstudios.ajscanpro.ui.screens.DocumentDetailScreen
import com.ajstudios.ajscanpro.ui.screens.DocumentsScreen
import com.ajstudios.ajscanpro.ui.screens.HomeScreen
import com.ajstudios.ajscanpro.ui.screens.ImageEditorScreen
import com.ajstudios.ajscanpro.ui.screens.OnboardingScreen
import com.ajstudios.ajscanpro.ui.screens.PdfViewerScreen
import com.ajstudios.ajscanpro.ui.screens.ScannerScreen
import com.ajstudios.ajscanpro.ui.screens.SettingsScreen
import com.ajstudios.ajscanpro.ui.screens.SignatureScreen
import com.ajstudios.ajscanpro.ui.screens.TextToPdfScreen
import com.ajstudios.ajscanpro.ui.screens.ToolsScreen
import com.ajstudios.ajscanpro.ui.screens.VaultScreen
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlinx.coroutines.launch

@Composable
fun AJScanApplication(
    repository: DocumentRepository,
    vaultManager: VaultManager,
    settings: SettingsStore,
) {
    var themeMode by remember { mutableStateOf(settings.themeMode) }
    AJScanTheme(themeMode) {
        AJScanNavigation(
            repository = repository,
            vaultManager = vaultManager,
            settings = settings,
            themeMode = themeMode,
            onThemeChange = {
                themeMode = it
                settings.themeMode = it
            },
        )
    }
}

private data class BottomTab(val route: String, val label: String, val icon: androidx.compose.ui.graphics.vector.ImageVector)

@Composable
private fun AJScanNavigation(
    repository: DocumentRepository,
    vaultManager: VaultManager,
    settings: SettingsStore,
    themeMode: String,
    onThemeChange: (String) -> Unit,
) {
    val context = LocalContext.current
    val navController = rememberNavController()
    val scope = rememberCoroutineScope()
    val pendingPages = remember { mutableStateListOf<String>() }
    val snackbar = remember { SnackbarHostState() }
    var globalError by remember { mutableStateOf<String?>(null) }
    var splitUri by remember { mutableStateOf<Uri?>(null) }
    var splitName by remember { mutableStateOf("Extracted pages") }
    var splitRange by remember { mutableStateOf("1") }
    var exportDocument by remember { mutableStateOf<DocumentEntity?>(null) }
    var exportText by remember { mutableStateOf<Pair<String, String>?>(null) }

    LaunchedEffect(repository) {
        runCatching { repository.prepareStorage() }
            .onFailure { globalError = it.message ?: "Local storage could not be prepared." }
    }

    val exportLauncher = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result: ActivityResult ->
        val destination = result.data?.data
        if (result.resultCode == android.app.Activity.RESULT_OK && destination != null) {
            val doc = exportDocument
            val text = exportText
            scope.launch {
                val outcome = runCatching {
                    when {
                        doc != null -> repository.exportDocument(doc, destination)
                        text != null -> repository.exportText(text.first, destination)
                        else -> error("No export is pending.")
                    }
                }
                if (outcome.isSuccess) snackbar.showSnackbar("Export saved using Android's file picker.")
                else globalError = outcome.exceptionOrNull()?.message ?: "Export failed."
            }
        }
        exportDocument = null
        exportText = null
    }

    fun launchExport(document: DocumentEntity) {
        exportDocument = document
        exportText = null
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = document.mimeType
            putExtra(Intent.EXTRA_TITLE, document.title + extensionFor(document))
        }
        exportLauncher.launch(intent)
    }

    fun launchTextExport(text: String, fileName: String) {
        exportDocument = null
        exportText = text to fileName
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "text/plain"
            putExtra(Intent.EXTRA_TITLE, fileName)
        }
        exportLauncher.launch(intent)
    }

    val importLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scope.launch {
            runCatching {
                val mimeType = context.contentResolver.getType(uri).orEmpty()
                if (mimeType.startsWith("image/")) {
                    val staged = repository.stageImage(uri)
                    navController.navigate(editorRoute("import", staged.absolutePath))
                } else {
                    val document = repository.importUri(uri)
                    navController.navigate("document/${document.id}")
                }
            }.onFailure { globalError = it.message ?: "The selected file could not be imported." }
        }
    }
    fun launchImport() = importLauncher.launch(arrayOf("application/pdf", "image/*"))

    val imagesToPdfLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
        if (uris.isNotEmpty()) scope.launch {
            runCatching { repository.createPdfFromUris(uris, "Image collection") }
                .onSuccess { navController.navigate("document/${it.id}") }
                .onFailure { globalError = it.message ?: "The PDF could not be created." }
        }
    }
    val mergeLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
        if (uris.isNotEmpty()) scope.launch {
            runCatching { repository.mergePdfUris(uris, "Merged document") }
                .onSuccess { navController.navigate("document/${it.id}") }
                .onFailure { globalError = it.message ?: "The PDFs could not be merged." }
        }
    }
    val splitLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            splitUri = uri
            splitRange = "1"
            splitName = "Extracted pages"
        }
    }
    val pdfToImagesLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scope.launch {
            val outcome = runCatching { repository.pdfToImages(uri) }
            if (outcome.isSuccess) {
                val result = outcome.getOrDefault(emptyList())
                if (result.isNotEmpty()) navController.navigate("document/${result.first().id}")
                else snackbar.showSnackbar("No pages were rendered.")
            } else {
                globalError = outcome.exceptionOrNull()?.message ?: "The PDF could not be converted."
            }
        }
    }

    val backStackEntry by navController.currentBackStackEntryAsState()
    val activeRoute = backStackEntry?.destination?.route.orEmpty()
    val currentTab = activeRoute.substringBefore('?').substringBefore('/').ifBlank { "home" }
    val bottomTabs = remember {
        listOf(
            BottomTab("home", "Home", Icons.Default.Home),
            BottomTab("documents", "Documents", Icons.Default.Description),
            BottomTab("tools", "Tools", Icons.Default.Tune),
            BottomTab("vault", "Vault", Icons.Default.Lock),
            BottomTab("settings", "Settings", Icons.Default.Settings),
        )
    }
    val showBottomBar = currentTab in bottomTabs.map(BottomTab::route)
    val startDestination = remember(settings) { if (settings.hasCompletedOnboarding) "home" else "onboarding" }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbar) },
        containerColor = MaterialTheme.colorScheme.background,
        bottomBar = {
            if (showBottomBar) {
                NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
                    bottomTabs.forEach { tab ->
                        NavigationBarItem(
                            selected = currentTab == tab.route,
                            onClick = {
                                navController.navigate(tab.route) {
                                    popUpTo("home") { saveState = true }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            },
                            icon = { Icon(tab.icon, contentDescription = tab.label) },
                            label = { Text(tab.label) },
                            alwaysShowLabel = true,
                        )
                    }
                }
            }
        },
    ) { padding ->
        NavHost(
            navController = navController,
            startDestination = startDestination,
            modifier = Modifier.fillMaxSize().padding(padding),
        ) {
            composable("onboarding") {
                OnboardingScreen(onDone = {
                    settings.hasCompletedOnboarding = true
                    navController.navigate("home") { popUpTo("onboarding") { inclusive = true } }
                })
            }
            composable("home") {
                HomeScreen(
                    repository = repository,
                    onScan = { navController.navigate("scan") },
                    onImport = ::launchImport,
                    onOpenDocuments = { navController.navigate("documents") },
                    onOpenTools = { navController.navigate("tools") },
                    onOpenVault = { navController.navigate("vault") },
                    onOpenSettings = { navController.navigate("settings") },
                    onOpenDocument = { navController.navigate("document/$it") },
                    onSearch = { query -> navController.navigate("documents?query=${Uri.encode(query)}") },
                )
            }
            composable(
                route = "documents?query={query}",
                arguments = listOf(navArgument("query") { type = NavType.StringType; defaultValue = "" }),
            ) { entry ->
                DocumentsScreen(
                    repository = repository,
                    initialQuery = entry.arguments?.getString("query").orEmpty(),
                    onOpenDocument = { navController.navigate("document/$it") },
                    onImport = ::launchImport,
                )
            }
            composable("tools") {
                ToolsScreen(
                    onImagesToPdf = { imagesToPdfLauncher.launch(arrayOf("image/*")) },
                    onMergePdfs = { mergeLauncher.launch(arrayOf("application/pdf")) },
                    onExtractPages = { splitLauncher.launch(arrayOf("application/pdf")) },
                    onPdfToImages = { pdfToImagesLauncher.launch(arrayOf("application/pdf")) },
                    onTextToPdf = { navController.navigate("text-to-pdf") },
                    onSignature = { navController.navigate("signature") },
                    onDocuments = { navController.navigate("documents") },
                )
            }
            composable("vault") { VaultScreen(repository, vaultManager) }
            composable("settings") {
                SettingsScreen(
                    repository = repository,
                    themeMode = themeMode,
                    onThemeChange = onThemeChange,
                    onOpenVault = { navController.navigate("vault") },
                    preservedTemporaryFiles = pendingPages.toSet(),
                )
            }
            composable("scan") {
                ScannerScreen(
                    pendingPages = pendingPages,
                    onCapture = { path -> navController.navigate(editorRoute("scan", path)) },
                    onRemovePage = { index ->
                        pendingPages.getOrNull(index)?.let { File(it).delete() }
                        if (index in pendingPages.indices) pendingPages.removeAt(index)
                    },
                    onMovePage = { from, to ->
                        if (from in pendingPages.indices && to in pendingPages.indices) {
                            val path = pendingPages.removeAt(from)
                            pendingPages.add(to, path)
                        }
                    },
                    onFinish = {
                        scope.launch {
                            runCatching { repository.createPdfFromImagePaths(pendingPages.toList(), scanTitle()) }
                                .onSuccess { document ->
                                    pendingPages.forEach { File(it).delete() }
                                    pendingPages.clear()
                                    navController.navigate("document/${document.id}")
                                }
                                .onFailure { globalError = it.message ?: "The scan could not be saved." }
                        }
                    },
                    onImport = ::launchImport,
                    onClose = { navController.popBackStack() },
                )
            }
            composable(
                route = "edit/{mode}?path={path}",
                arguments = listOf(
                    navArgument("mode") { type = NavType.StringType },
                    navArgument("path") { type = NavType.StringType },
                ),
            ) { entry ->
                val mode = entry.arguments?.getString("mode") ?: "import"
                val path = entry.arguments?.getString("path").orEmpty()
                ImageEditorScreen(
                    imagePath = path,
                    mode = mode,
                    onAddPage = { processedPath -> pendingPages.add(processedPath) },
                    onSaveImage = { processedPath -> repository.saveImageFromPath(processedPath, fileTitle(processedPath)).id },
                    onCreatePdf = { processedPath -> repository.createPdfFromImagePaths(listOf(processedPath), fileTitle(processedPath)).id },
                    onPageAdded = { navController.popBackStack("scan", inclusive = false) },
                    onSaved = { id -> navController.navigate("document/$id") },
                    onBack = { navController.popBackStack() },
                )
            }
            composable(
                route = "document/{id}",
                arguments = listOf(navArgument("id") { type = NavType.StringType }),
            ) { entry ->
                val id = entry.arguments?.getString("id").orEmpty()
                DocumentDetailScreen(
                    documentId = id,
                    repository = repository,
                    onBack = { navController.popBackStack() },
                    onOpenPdf = { navController.navigate("viewer/$it") },
                    onShareFile = { document -> shareDocument(context, document) },
                    onExportFile = ::launchExport,
                    onExportText = ::launchTextExport,
                    onDelete = { navController.popBackStack() },
                )
            }
            composable(
                route = "viewer/{id}",
                arguments = listOf(navArgument("id") { type = NavType.StringType }),
            ) { entry ->
                val id = entry.arguments?.getString("id").orEmpty()
                var document by remember(id) { mutableStateOf<DocumentEntity?>(null) }
                LaunchedEffect(id) { document = repository.getDocument(id) }
                if (document == null) {
                    androidx.compose.material3.CircularProgressIndicator()
                } else {
                    PdfViewerScreen(document!!.path, document!!.title) { navController.popBackStack() }
                }
            }
            composable("text-to-pdf") {
                TextToPdfScreen(
                    onBack = { navController.popBackStack() },
                    onCreate = { title, text ->
                        scope.launch {
                            runCatching { repository.createTextPdf(text, title) }
                                .onSuccess { navController.navigate("document/${it.id}") }
                                .onFailure { globalError = it.message ?: "The PDF could not be created." }
                        }
                    },
                )
            }
            composable("signature") {
                SignatureScreen(
                    repository = repository,
                    onBack = { navController.popBackStack() },
                    onSigned = { id -> navController.navigate("document/$id") },
                )
            }
        }
    }

    splitUri?.let { uri ->
        AlertDialog(
            onDismissRequest = { splitUri = null },
            title = { Text("Extract PDF pages") },
            text = {
                androidx.compose.foundation.layout.Column {
                    Text("Enter page numbers and ranges, for example 1, 3-5. The output is a new PDF; the source is unchanged.")
                    androidx.compose.material3.OutlinedTextField(value = splitRange, onValueChange = { splitRange = it.take(80) }, label = { Text("Pages") }, singleLine = true)
                    androidx.compose.material3.OutlinedTextField(value = splitName, onValueChange = { splitName = it.take(80) }, label = { Text("New PDF name") }, singleLine = true)
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    splitUri = null
                    scope.launch {
                        runCatching { repository.extractPages(uri, splitRange, splitName) }
                            .onSuccess { navController.navigate("document/${it.id}") }
                            .onFailure { globalError = it.message ?: "The page range could not be extracted." }
                    }
                }) { Text("Create extracted PDF") }
            },
            dismissButton = { TextButton(onClick = { splitUri = null }) { Text("Cancel") } },
        )
    }
    if (globalError != null) {
        AlertDialog(
            onDismissRequest = { globalError = null },
            title = { Text("Could not complete") },
            text = { Text(globalError!!) },
            confirmButton = { TextButton(onClick = { globalError = null }) { Text("OK") } },
        )
    }
}

private fun editorRoute(mode: String, path: String): String = "edit/$mode?path=${Uri.encode(path)}"

private fun scanTitle(): String = "Scan · ${SimpleDateFormat("d MMM yyyy, HH-mm", Locale.getDefault()).format(Date())}"

private fun fileTitle(path: String): String {
    val name = File(path).nameWithoutExtension
    return if (name.startsWith("import_")) {
        name.removePrefix("import_").substringBeforeLast('_').ifBlank { "Imported image" }
    } else {
        "Edited image"
    }
}

private fun extensionFor(document: DocumentEntity): String = when (document.mimeType.lowercase()) {
    "application/pdf" -> ".pdf"
    "image/png" -> ".png"
    "image/webp" -> ".webp"
    "image/heic" -> ".heic"
    else -> ".jpg"
}

private fun shareDocument(context: android.content.Context, document: DocumentEntity) {
    val file = File(document.path)
    val uri = FileProvider.getUriForFile(context, "${context.packageName}.files", file)
    val intent = Intent(Intent.ACTION_SEND).apply {
        type = document.mimeType
        putExtra(Intent.EXTRA_STREAM, uri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    context.startActivity(Intent.createChooser(intent, "Share ${document.title}"))
}
