package ai.ajmovie.assistant.ui

import ai.ajmovie.assistant.app.SessionController
import ai.ajmovie.assistant.capture.ProjectionConsentActivity
import ai.ajmovie.assistant.core.ALog
import ai.ajmovie.assistant.core.AudioSource
import ai.ajmovie.assistant.core.LanguageCatalog
import ai.ajmovie.assistant.core.Prefs
import ai.ajmovie.assistant.core.RecentVideo
import ai.ajmovie.assistant.core.SubtitleLibraryStore
import ai.ajmovie.assistant.overlay.FloatingAssistantService
import ai.ajmovie.assistant.overlay.OverlayPermission
import ai.ajmovie.assistant.player.PlayerActivity
import ai.ajmovie.assistant.ui.screens.DiagnosticsScreen
import ai.ajmovie.assistant.ui.screens.FloatingSetupScreen
import ai.ajmovie.assistant.ui.screens.HomeScreen
import ai.ajmovie.assistant.ui.screens.LanguagesScreen
import ai.ajmovie.assistant.ui.screens.LibraryScreen
import ai.ajmovie.assistant.ui.screens.ModelsScreen
import ai.ajmovie.assistant.ui.screens.OnboardingScreen
import ai.ajmovie.assistant.ui.screens.ProvidersScreen
import ai.ajmovie.assistant.ui.screens.SettingsScreen
import ai.ajmovie.assistant.ui.screens.StyleScreen
import ai.ajmovie.assistant.ui.screens.TranscriptScreen
import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.Toast

/**
 * Single-activity host. Screens are plain Views built in code, so navigation is instant and
 * there is no fragment/DI machinery to slow the overlay's owner down.
 */
class MainActivity : Activity() {

    companion object {
        const val EXTRA_SCREEN = "screen"
        private const val REQ_RECORD_AUDIO = 1001
        private const val REQ_NOTIFICATIONS = 1002
        private const val REQ_PICK_VIDEO = 1003
        private const val REQ_PICK_SUBTITLE = 1004
    }

    private lateinit var container: FrameLayout
    private lateinit var contentFrame: FrameLayout
    private lateinit var navBar: LinearLayout
    private var currentRoute = "home"
    private val history = ArrayDeque<String>()
    private var pendingPermissionAction: (() -> Unit)? = null
    private var lastPermissionSnapshot = ""

    private val mainRoutes = listOf(
        Triple("home", "⌂", "Home"),
        Triple("languages", "语", "Languages"),
        Triple("style", "Aa", "Style"),
        Triple("library", "▤", "Library"),
        Triple("settings", "⚙", "Settings")
    )

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        buildShell()
        val requested = intent?.getStringExtra(EXTRA_SCREEN)
        val route = when {
            requested != null -> requested
            !Prefs.onboarded -> "onboarding"
            else -> "home"
        }
        render(route, reset = true)
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        intent?.getStringExtra(EXTRA_SCREEN)?.let { render(it, reset = true) }
    }

    override fun onResume() {
        super.onResume()
        val snapshot = permissionSnapshot()
        if (snapshot != lastPermissionSnapshot) {
            lastPermissionSnapshot = snapshot
            render(currentRoute, reset = true)
        }
    }

    private fun permissionSnapshot(): String = listOf(
        OverlayPermission.canDraw(this),
        checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED,
        hasNotificationPermission(),
        FloatingAssistantService.isRunningProcessWide
    ).joinToString(",")

    // ------------------------------------------------------------------- shell
    private fun buildShell() {
        container = FrameLayout(this).apply { setBackgroundColor(Ui.BG) }
        contentFrame = FrameLayout(this).apply { id = View.generateViewId() }
        navBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(Ui.dp(this@MainActivity, 8f), Ui.dp(this@MainActivity, 8f), Ui.dp(this@MainActivity, 8f), Ui.dp(this@MainActivity, 10f))
            background = Ui.gradient(0x00000000, 0xFF0B0B14.toInt(), 0).apply { gradientType = android.graphics.drawable.GradientDrawable.LINEAR_GRADIENT }
        }
        container.addView(contentFrame, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        container.addView(navBar, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM))
        setContentView(container)
    }

    private fun buildNavBar() {
        navBar.removeAllViews()
        mainRoutes.forEach { (route, glyph, label) ->
            val active = currentRoute == route
            val item = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
                setPadding(0, Ui.dp(this@MainActivity, 6f), 0, Ui.dp(this@MainActivity, 6f))
                isClickable = true
                if (active) {
                    background = Ui.gradient(0x33A78BFA, 0x1A22D3EE, Ui.dp(this@MainActivity, 16f))
                }
                setOnClickListener { render(route, reset = false) }
            }
            item.addView(
                Ui.text(this, glyph, 16f, if (active) Ui.TEXT else Ui.TEXT_FAINT, Ui.FONT_MEDIUM, Gravity.CENTER)
            )
            item.addView(Ui.text(this, label, 10f, if (active) Ui.BLUE else Ui.TEXT_FAINT, Ui.FONT_MEDIUM, Gravity.CENTER))
            navBar.addView(item, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        }
    }

    // -------------------------------------------------------------- navigation
    fun render(route: String, reset: Boolean = false) {
        if (!reset && route != currentRoute) history.addLast(currentRoute)
        currentRoute = route
        val view: View = when (route) {
            "onboarding" -> OnboardingScreen.build(this)
            "home" -> HomeScreen.build(this)
            "floating" -> FloatingSetupScreen.build(this)
            "languages" -> LanguagesScreen.build(this)
            "style" -> StyleScreen.build(this)
            "models" -> ModelsScreen.build(this)
            "library" -> LibraryScreen.build(this)
            "transcript" -> TranscriptScreen.build(this)
            "settings" -> SettingsScreen.build(this)
            "providers" -> ProvidersScreen.build(this)
            "diagnostics" -> DiagnosticsScreen.build(this)
            else -> HomeScreen.build(this)
        }
        contentFrame.removeAllViews()
        contentFrame.addView(view, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        val showNav = route !in setOf("onboarding", "transcript", "diagnostics")
        navBar.visibility = if (showNav) View.VISIBLE else View.GONE
        if (showNav) buildNavBar()
        contentFrame.setPadding(0, 0, 0, if (showNav) Ui.dp(this, 72f) else 0)
        ALog.d("MainActivity", "route=$route")
    }

    fun navigate(route: String) = render(route)
    fun refresh() = render(currentRoute, reset = true)

    fun goBack() {
        val previous = history.removeLastOrNull() ?: "home"
        render(previous, reset = true)
    }

    // ------------------------------------------------------------- permissions
    fun ensureOverlay(action: (() -> Unit)? = null) {
        if (OverlayPermission.canDraw(this)) {
            action?.invoke()
            return
        }
        pendingPermissionAction = action
        Toast.makeText(this, "Allow “Display over other apps” for AJ Movie AI", Toast.LENGTH_LONG).show()
        OverlayPermission.request(this)
    }

    fun ensureMic(action: (() -> Unit)? = null) {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            action?.invoke()
            return
        }
        pendingPermissionAction = action
        requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), REQ_RECORD_AUDIO)
    }

    fun ensureNotifications(action: (() -> Unit)? = null) {
        if (hasNotificationPermission()) {
            action?.invoke()
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pendingPermissionAction = action
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_NOTIFICATIONS)
        } else {
            action?.invoke()
        }
    }

    fun hasNotificationPermission(): Boolean =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU)
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        else true

    fun hasMicPermission(): Boolean =
        checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        val granted = grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED
        when (requestCode) {
            REQ_RECORD_AUDIO -> {
                if (granted) {
                    pendingPermissionAction?.invoke()
                } else {
                    Toast.makeText(
                        this,
                        "Microphone is required for microphone-mode subtitles. Internal audio mode needs screen-capture consent instead.",
                        Toast.LENGTH_LONG
                    ).show()
                }
            }
            REQ_NOTIFICATIONS -> {
                if (granted) pendingPermissionAction?.invoke()
            }
        }
        pendingPermissionAction = null
        refresh()
    }

    // ------------------------------------------------------------ floating flow
    fun startFloatingAssistant() {
        ensureOverlay {
            ensureNotifications {
                if (!FloatingAssistantService.isRunningProcessWide) FloatingAssistantService.start(this)
                FloatingAssistantService.send(this, FloatingAssistantService.ACTION_SHOW_PANEL)
                Toast.makeText(this, "Floating assistant is live — switch to your movie", Toast.LENGTH_SHORT).show()
                lastPermissionSnapshot = permissionSnapshot()
                moveTaskToBack(true)
            }
        }
    }

    fun stopFloatingAssistant() {
        FloatingAssistantService.stop(this)
        Toast.makeText(this, "Floating assistant stopped", Toast.LENGTH_SHORT).show()
        refresh()
    }

    fun requestInternalAudioConsent() {
        val intent = Intent(this, ProjectionConsentActivity::class.java)
        startActivity(intent)
    }

    fun toggleCaptions() {
        if (SessionController.isRunning) {
            FloatingAssistantService.send(this, FloatingAssistantService.ACTION_STOP_CAPTIONS)
        } else {
            val source = Prefs.audioSource
            if (source == AudioSource.INTERNAL) {
                ensureNotifications { requestInternalAudioConsent() }
            } else {
                ensureMic {
                    ensureNotifications {
                        if (!FloatingAssistantService.isRunningProcessWide) FloatingAssistantService.start(this)
                        FloatingAssistantService.send(this, FloatingAssistantService.ACTION_TOGGLE_CAPTIONS)
                    }
                }
            }
        }
        refresh()
    }

    // --------------------------------------------------------------- media flow
    fun pickVideo() {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "video/*"
            putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("video/*"))
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
        }
        startActivityForResult(intent, REQ_PICK_VIDEO)
    }

    fun pickSubtitleFile() {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "*/*"
            putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("text/*", "application/x-subrip", "application/octet-stream"))
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        startActivityForResult(intent, REQ_PICK_SUBTITLE)
    }

    fun openPlayer(uri: Uri, displayName: String? = null, subtitleUri: String? = null) {
        runCatching {
            contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        val name = displayName ?: SubtitleLibraryStore.queryDisplayName(this, uri) ?: "Local video"
        Prefs.touchRecent(
            RecentVideo(
                uri = uri.toString(),
                displayName = name,
                lastPositionMs = 0,
                durationMs = 0,
                lastOpenedAt = System.currentTimeMillis()
            )
        )
        val intent = Intent(this, PlayerActivity::class.java).apply {
            data = uri
            putExtra(PlayerActivity.EXTRA_TITLE, name)
            subtitleUri?.let { putExtra(PlayerActivity.EXTRA_SUBTITLE_URI, it) }
        }
        startActivity(intent)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (resultCode != RESULT_OK) return
        val uri = data?.data ?: return
        when (requestCode) {
            REQ_PICK_VIDEO -> openPlayer(uri)
            REQ_PICK_SUBTITLE -> {
                val track = SubtitleLibraryStore.importUri(this, uri)
                if (track == null) {
                    Toast.makeText(this, "That file is not a readable SRT/VTT subtitle", Toast.LENGTH_LONG).show()
                } else {
                    Toast.makeText(this, "Imported ${track.cues.size} cues", Toast.LENGTH_SHORT).show()
                    render("library", reset = true)
                }
            }
        }
    }

    fun languageSummary(): String {
        val src = if (Prefs.autoDetect) "Auto" else LanguageCatalog.label(Prefs.sourceLang)
        val dst = if (Prefs.targetLang.isBlank()) "no translation" else LanguageCatalog.label(Prefs.targetLang)
        return "$src → $dst"
    }
}
