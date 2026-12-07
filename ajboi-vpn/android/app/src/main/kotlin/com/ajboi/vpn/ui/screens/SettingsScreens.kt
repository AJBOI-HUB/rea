package com.ajboi.vpn.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.ajboi.vpn.BuildConfig
import com.ajboi.vpn.ui.SettingsUiState
import com.ajboi.vpn.ui.components.SectionCard
import com.ajboi.vpn.vpn.VpnState
import com.ajboi.vpn.ui.components.SectionTitle
import com.ajboi.vpn.ui.theme.CyanConfirm
import com.ajboi.vpn.ui.theme.ElectricBlue
import com.ajboi.vpn.ui.theme.HairlineBorder
import com.ajboi.vpn.ui.theme.TextSecondary

@Composable
private fun ToggleRow(
    title: String,
    description: String? = null,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
) {
    Row(
        Modifier.fillMaxWidth().padding(vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleMedium)
            if (description != null) {
                Spacer(Modifier.height(2.dp))
                Text(description, style = MaterialTheme.typography.bodyMedium, color = TextSecondary)
            }
        }
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}

@Composable
fun SecurityScreen(
    settings: SettingsUiState,
    vpnState: VpnState,
    onAutoConnect: (Boolean) -> Unit,
    onAutoReconnect: (Boolean) -> Unit,
    onNetworkSwitching: (Boolean) -> Unit,
    onOpenSystemVpnSettings: () -> Unit,
) {
    Column(
        Modifier
            .padding(horizontal = 20.dp)
            .verticalScroll(rememberScrollState()),
    ) {
        Text("Security", style = MaterialTheme.typography.headlineMedium)
        Spacer(Modifier.height(14.dp))

        SectionCard {
            SectionTitle("Protection")
            ToggleRow(
                "Auto-connect on launch",
                "Starts the tunnel when the app opens and VPN consent is already granted.",
                settings.autoConnect,
                onAutoConnect,
            )
            ToggleRow(
                "Automatic reconnection",
                "Re-establishes the tunnel with backoff when the handshake goes stale.",
                settings.autoReconnect,
                onAutoReconnect,
            )
            ToggleRow(
                "Reconnect on network change",
                "Rebinds the tunnel after Wi-Fi ↔ mobile data handovers.",
                settings.networkSwitching,
                onNetworkSwitching,
            )
        }

        Spacer(Modifier.height(14.dp))

        SectionCard {
            SectionTitle("Leak protection")
            Text(
                "DNS leak protection",
                style = MaterialTheme.typography.titleMedium,
            )
            Spacer(Modifier.height(4.dp))
            Text(
                "Always on. The WireGuard interface carries its own DNS resolver, so name lookups are answered inside the tunnel and cannot escape to your carrier's resolver while connected.",
                style = MaterialTheme.typography.bodyMedium,
                color = TextSecondary,
            )
            Spacer(Modifier.height(14.dp))
            Text("IPv6", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(4.dp))
            Text(
                when (vpnState) {
                    is VpnState.Connected ->
                        if (vpnState.ipv6LeakSafe) {
                            "This session routes IPv6 through the tunnel (::/0), so v6 cannot fall back to your carrier."
                        } else {
                            "This server issued no IPv6 address, so the tunnel is IPv4-only. There is no v6 capability to leak, and the app does not pretend otherwise."
                        }
                    else ->
                        "Dual-stack servers route IPv6 through the tunnel (::/0) so v6 cannot bypass it. If the server you pick issues no IPv6 address, the tunnel is IPv4-only and the app says so."
                },
                style = MaterialTheme.typography.bodyMedium,
                color = TextSecondary,
            )
            Spacer(Modifier.height(14.dp))
            Text("Kill switch", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(4.dp))
            Text(
                "Android exposes a real kill switch only as system Always-on VPN + Block connections without VPN. Configure it in Android settings for this app; AJBOI cannot toggle it programmatically.",
                style = MaterialTheme.typography.bodyMedium,
                color = TextSecondary,
            )
            Spacer(Modifier.height(10.dp))
            FlatButton("Open Android VPN settings", onOpenSystemVpnSettings)
        }

        Spacer(Modifier.height(14.dp))

        SectionCard {
            SectionTitle("What this app does and does not do")
            Bullet("Encrypts traffic between this device and the AJBOI exit node using WireGuard (ChaCha20-Poly1305, Curve25519).")
            Bullet("Hides your IP address from sites you visit, from the exit node's perspective as the exit node's IP.")
            Bullet("Does not make you anonymous. Accounts you are signed into, browser fingerprints and timing still identify you.")
            Bullet("Does not sell, share or profile your traffic. There is no analytics SDK in this build.")
        }
        Spacer(Modifier.height(24.dp))
    }
}

@Composable
fun SettingsScreen(
    settings: SettingsUiState,
    onTheme: (String) -> Unit,
    onNotifications: (Boolean) -> Unit,
    onAutoConnect: (Boolean) -> Unit,
    onDiagnostics: () -> Unit,
) {
    Column(
        Modifier
            .padding(horizontal = 20.dp)
            .verticalScroll(rememberScrollState()),
    ) {
        Text("Settings", style = MaterialTheme.typography.headlineMedium)
        Spacer(Modifier.height(14.dp))

        SectionCard {
            SectionTitle("Appearance")
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                ThemeChip("Dark", settings.theme == "dark") { onTheme("dark") }
                ThemeChip("Light", settings.theme == "light") { onTheme("light") }
                ThemeChip("System", settings.theme == "system") { onTheme("system") }
            }
        }
        Spacer(Modifier.height(14.dp))
        SectionCard {
            SectionTitle("Behaviour")
            ToggleRow("Connection notifications", "Show tunnel status in the notification shade.", settings.notifications, onNotifications)
            ToggleRow("Auto-connect on launch", null, settings.autoConnect, onAutoConnect)
        }
        Spacer(Modifier.height(14.dp))
        SectionCard {
            SectionTitle("Diagnostics")
            Text(
                "Runs local checks: backend reachability, server probes, tunnel state, DNS and exit-IP verification. Secrets are never printed.",
                style = MaterialTheme.typography.bodyMedium,
                color = TextSecondary,
            )
            Spacer(Modifier.height(10.dp))
            FlatButton("Open diagnostics", onDiagnostics)
        }
        Spacer(Modifier.height(14.dp))
        SectionCard {
            SectionTitle("App information")
            InfoLine("Package", BuildConfig.APPLICATION_ID)
            InfoLine("Version", "${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})")
            InfoLine("API", BuildConfig.API_BASE_URL)
            InfoLine("Engine", "WireGuard userspace (wg-go)")
            InfoLine("Analytics", "None")
        }
        Spacer(Modifier.height(24.dp))
    }
}

@Composable
fun AboutScreen(onPrivacy: () -> Unit, onLicenses: () -> Unit) {
    Column(
        Modifier
            .padding(horizontal = 20.dp)
            .verticalScroll(rememberScrollState()),
    ) {
        Text("AJBOI VPN", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Black)
        Text("Free. Encrypted. Straightforward.", style = MaterialTheme.typography.bodyMedium, color = CyanConfirm)
        Spacer(Modifier.height(16.dp))

        SectionCard {
            SectionTitle("Version")
            InfoLine("Version", BuildConfig.VERSION_NAME)
            InfoLine("Build", BuildConfig.VERSION_CODE.toString())
            InfoLine("Package", BuildConfig.APPLICATION_ID)
        }
        Spacer(Modifier.height(14.dp))
        SectionCard {
            SectionTitle("Legal")
            LinkRow("Privacy policy", onPrivacy)
            LinkRow("Open-source licenses", onLicenses)
        }
        Spacer(Modifier.height(14.dp))
        SectionCard {
            SectionTitle("Support")
            Text(
                "Support runs through the AJBOI control-plane operator. Include your app version and the diagnostics report — never your WireGuard private key.",
                style = MaterialTheme.typography.bodyMedium,
                color = TextSecondary,
            )
            Spacer(Modifier.height(8.dp))
            InfoLine("Contact", "support@ajboi.vpn")
        }
        Spacer(Modifier.height(14.dp))
        SectionCard {
            SectionTitle("Honest privacy statement")
            Bullet("No account, no email, no phone number required.")
            Bullet("No browsing history is stored on the device or on the server.")
            Bullet("Per-device traffic counters exist only to enforce server capacity.")
            Bullet("A VPN hides your IP from destination sites; it does not make you anonymous.")
        }
        Spacer(Modifier.height(24.dp))
    }
}

@Composable
private fun Bullet(text: String) {
    Row(Modifier.padding(vertical = 4.dp)) {
        Text("•  ", color = ElectricBlue)
        Text(text, style = MaterialTheme.typography.bodyMedium, color = TextSecondary)
    }
}

@Composable
private fun InfoLine(label: String, value: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 5.dp), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, style = MaterialTheme.typography.bodyMedium)
        Text(value, style = MaterialTheme.typography.bodyMedium, color = TextSecondary)
    }
}

@Composable
private fun ThemeChip(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
) {
    Row(
        Modifier
            .clip(RoundedCornerShape(50))
            .background(if (selected) ElectricBlue.copy(alpha = 0.18f) else MaterialTheme.colorScheme.surfaceVariant)
            .clickable(onClick = onClick)
            .padding(horizontal = 18.dp, vertical = 9.dp),
    ) {
        Text(
            label,
            style = MaterialTheme.typography.labelLarge,
            color = if (selected) ElectricBlue else TextSecondary,
        )
    }
}

@Composable
private fun FlatButton(label: String, onClick: () -> Unit) {
    Row(
        Modifier
            .clip(RoundedCornerShape(12.dp))
            .background(ElectricBlue.copy(alpha = 0.12f))
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 11.dp),
    ) {
        Text(label, style = MaterialTheme.typography.labelLarge, color = ElectricBlue)
    }
}

@Composable
private fun LinkRow(label: String, onClick: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f))
            .clickable(onClick = onClick)
            .padding(14.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(label, style = MaterialTheme.typography.titleMedium)
        Text("›", color = TextSecondary)
    }
    Spacer(Modifier.height(8.dp))
}
