package com.ajboi.vpn.ui

import android.content.Intent
import android.net.VpnService
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.compose.runtime.State
import androidx.lifecycle.lifecycleScope
import com.ajboi.vpn.AjboiVpnApp
import com.ajboi.vpn.ui.diagnostics.DiagnosticsRunner
import com.ajboi.vpn.ui.screens.AboutScreen
import com.ajboi.vpn.ui.screens.DiagnosticCheck
import com.ajboi.vpn.ui.screens.DiagnosticsScreen
import com.ajboi.vpn.ui.screens.Docs
import com.ajboi.vpn.ui.screens.HomeScreen
import com.ajboi.vpn.ui.screens.LegalScreen
import com.ajboi.vpn.ui.screens.LocationsScreen
import com.ajboi.vpn.ui.screens.SecurityScreen
import com.ajboi.vpn.ui.screens.SettingsScreen
import com.ajboi.vpn.ui.theme.AjboiTheme
import com.ajboi.vpn.ui.theme.ElectricBlue
import com.ajboi.vpn.ui.theme.TextSecondary
import com.ajboi.vpn.vpn.AjboiVpnService
import com.ajboi.vpn.vpn.VpnState
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {

    private lateinit var vm: VpnViewModel

    /**
     * Systems VPN consent. Only RESULT_OK means the user granted permission; a refusal is
     * surfaced as an error instead of a fake "connected" state.
     */
    private val vpnConsent =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            vm.onVpnPermissionResult(result.resultCode == RESULT_OK)
        }

    private val notificationConsent =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { /* notification is optional */ }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        vm = ViewModelProvider(this)[VpnViewModel::class.java]

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            notificationConsent.launch(android.Manifest.permission.POST_NOTIFICATIONS)
        }

        setContent {
            val theme by vm.theme.collectAsStateWithLifecycle()
            AjboiTheme(themePreference = theme) {
                AjboiRoot(
                    vm = vm,
                    onRequestVpnConsent = ::requestVpnConsent,
                    onOpenSystemVpnSettings = ::openVpnSettings,
                )
            }
        }
        maybeAutoConnect()
    }

    private fun maybeAutoConnect() {
        lifecycleScope.launch {
            val app = application as AjboiVpnApp
            val enabled = app.container.settings.autoConnect().first()
            val idle = AjboiVpnService.state.value is VpnState.Disconnected
            if (enabled && idle && VpnService.prepare(this@MainActivity) == null) {
                vm.requestConnect()
            }
        }
    }

    private fun requestVpnConsent() {
        val intent = VpnService.prepare(this)
        if (intent != null) vpnConsent.launch(intent) else vm.onVpnPermissionResult(true)
    }

    private fun openVpnSettings() {
        runCatching { startActivity(Intent(Settings.ACTION_VPN_SETTINGS)) }
    }

    override fun onResume() {
        super.onResume()
        // Consent may have been granted from system settings (Always-on VPN) while we were away.
        if (vm.vpnPermissionNeeded.value && VpnService.prepare(this) == null) {
            vm.onVpnPermissionResult(true)
        }
    }
}

private enum class Tab(val label: String, val glyph: String) {
    HOME("Home", "◉"),
    LOCATIONS("Servers", "◎"),
    SECURITY("Security", "⛨"),
    SETTINGS("Settings", "⚙"),
    ABOUT("About", "ℹ"),
}

@Composable
private fun AjboiRoot(
    vm: VpnViewModel,
    onRequestVpnConsent: () -> Unit,
    onOpenSystemVpnSettings: () -> Unit,
) {
    val state by vm.state.collectAsStateWithLifecycle()
    val metrics by vm.metrics.collectAsStateWithLifecycle()
    val servers by vm.servers.collectAsStateWithLifecycle()
    val settings by vm.settings.collectAsStateWithLifecycle()
    val refreshing by vm.refreshing.collectAsStateWithLifecycle()
    val directoryError by vm.directoryError.collectAsStateWithLifecycle()
    val permissionNeeded by vm.vpnPermissionNeeded.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    // LocalContext.current is a @Composable read, so it is resolved once here and captured by
    // the launch blocks below; reading it inside a coroutine lambda does not compile.
    val context = LocalContext.current

    var tab by remember { mutableStateOf(Tab.HOME) }
    var showPrivacy by remember { mutableStateOf(false) }
    var showLicenses by remember { mutableStateOf(false) }
    var showDiagnostics by remember { mutableStateOf(false) }
    var checks by remember { mutableStateOf<List<DiagnosticCheck>>(emptyList()) }
    var diagRunning by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) { vm.refreshServers() }

    // A service cannot show the system consent dialog; the activity must.
    LaunchedEffect(permissionNeeded) {
        if (permissionNeeded) {
            vm.clearPermissionRequest()
            onRequestVpnConsent()
        }
    }

    val selectedLabel = when {
        settings.selectedServerId == "auto" ->
            servers.firstOrNull { it.isSelectable }?.zone?.let { "Automatic · $it" } ?: "Automatic"
        else ->
            servers.firstOrNull { it.dto.id == settings.selectedServerId }?.zone
                ?: settings.lastServerName.ifBlank { "Choose location" }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        bottomBar = { BottomNav(current = tab, onSelect = { tab = it; showPrivacy = false; showLicenses = false; showDiagnostics = false }) },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when {
                showPrivacy -> LegalScreen("Privacy policy", Docs.PRIVACY) { showPrivacy = false }
                showLicenses -> LegalScreen("Open-source licenses", Docs.LICENSES) { showLicenses = false }
                showDiagnostics -> DiagnosticsScreen(
                    checks = checks,
                    running = diagRunning,
                    onRun = {
                        diagRunning = true
                        scope.launch {
                            checks = DiagnosticsRunner(context).run()
                            diagRunning = false
                        }
                    },
                    onBack = { showDiagnostics = false },
                )
                tab == Tab.HOME -> HomeScreen(
                    state = state,
                    metrics = metrics,
                    selectedServerLabel = selectedLabel,
                    onToggle = {
                        when (state) {
                            is VpnState.Connected,
                            is VpnState.Preparing,
                            is VpnState.Handshaking,
                            is VpnState.Reconnecting,
                            is VpnState.Disconnecting,
                            -> vm.disconnect()
                            else -> vm.requestConnect()
                        }
                    },
                    onPickServer = { tab = Tab.LOCATIONS },
                )
                tab == Tab.LOCATIONS -> LocationsScreen(
                    servers = servers,
                    selectedId = settings.selectedServerId,
                    autoSelectedLabel = servers.firstOrNull { it.isSelectable }?.zone,
                    refreshing = refreshing,
                    error = directoryError,
                    onRefresh = vm::refreshServers,
                    onSelect = vm::selectServer,
                    onSelectAuto = vm::selectAutomatic,
                )
                tab == Tab.SECURITY -> SecurityScreen(
                    settings = settings,
                    vpnState = state,
                    onAutoConnect = vm::setAutoConnect,
                    onAutoReconnect = vm::setAutoReconnect,
                    onNetworkSwitching = vm::setNetworkSwitching,
                    onOpenSystemVpnSettings = onOpenSystemVpnSettings,
                )
                tab == Tab.SETTINGS -> SettingsScreen(
                    settings = settings,
                    onTheme = vm::setTheme,
                    onNotifications = vm::setNotifications,
                    onAutoConnect = vm::setAutoConnect,
                    onDiagnostics = {
                        showDiagnostics = true
                        diagRunning = true
                        scope.launch {
                            checks = DiagnosticsRunner(context).run()
                            diagRunning = false
                        }
                    },
                )
                else -> AboutScreen(
                    onPrivacy = { showPrivacy = true },
                    onLicenses = { showLicenses = true },
                )
            }
        }
    }
}

@Composable
private fun BottomNav(current: Tab, onSelect: (Tab) -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.background)
            .windowInsetsPadding(WindowInsets.navigationBars)
            .padding(horizontal = 6.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.SpaceEvenly,
    ) {
        Tab.entries.forEach { tab ->
            val selected = tab == current
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier
                    .clip(CircleShape)
                    .background(if (selected) ElectricBlue.copy(alpha = 0.14f) else Color.Transparent)
                    .clickable { onSelect(tab) }
                    .padding(horizontal = 12.dp, vertical = 6.dp),
            ) {
                Text(tab.glyph, color = if (selected) ElectricBlue else TextSecondary)
                Spacer(Modifier.height(2.dp))
                Text(
                    tab.label,
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
                    color = if (selected) ElectricBlue else TextSecondary,
                )
            }
        }
    }
}
