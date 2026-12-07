package com.ajboi.vpn.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.ajboi.vpn.servers.ServerUi
import com.ajboi.vpn.ui.components.Pill
import com.ajboi.vpn.ui.components.SectionCard
import com.ajboi.vpn.ui.components.SectionTitle
import com.ajboi.vpn.ui.components.StatusDot
import com.ajboi.vpn.ui.components.StatusKind
import com.ajboi.vpn.ui.theme.CyanConfirm
import com.ajboi.vpn.ui.theme.ElectricBlue
import com.ajboi.vpn.ui.theme.HairlineBorder
import com.ajboi.vpn.ui.theme.RoseError
import com.ajboi.vpn.ui.theme.TextSecondary

@Composable
fun LocationsScreen(
    servers: List<ServerUi>,
    selectedId: String,
    autoSelectedLabel: String?,
    refreshing: Boolean,
    error: String?,
    onRefresh: () -> Unit,
    onSelect: (ServerUi) -> Unit,
    onSelectAuto: () -> Unit,
) {
    Column(Modifier.padding(horizontal = 20.dp)) {
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column {
                Text("Locations", style = MaterialTheme.typography.headlineMedium)
                Text(
                    if (servers.isEmpty()) "No exit servers published" else "${servers.size} exit servers",
                    style = MaterialTheme.typography.bodyMedium,
                    color = TextSecondary,
                )
            }
            IconButton(onClick = onRefresh, enabled = !refreshing) {
                if (refreshing) {
                    CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp, color = ElectricBlue)
                } else {
                    Icon(Icons.Filled.Refresh, contentDescription = "Refresh", tint = ElectricBlue)
                }
            }
        }

        Spacer(Modifier.height(12.dp))

        if (error != null && servers.isEmpty()) {
            SectionCard {
                Text("Control plane unreachable", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(6.dp))
                Text(error, style = MaterialTheme.typography.bodyMedium, color = RoseError)
                Spacer(Modifier.height(10.dp))
                Text(
                    "The app will not fake a server list. Deploy the backend (see backend/README.md) and set AJBOI_API_BASE_URL.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = TextSecondary,
                )
            }
        } else if (servers.isEmpty()) {
            SectionCard {
                Text("No servers published yet", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(6.dp))
                Text(
                    "The directory responded, but no exit server is active. An operator has to add and " +
                        "approve one in the admin dashboard before this list fills in.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = TextSecondary,
                )
            }
        } else {

        LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            item {
                AutoServerRow(
                    selected = selectedId == "auto",
                    subtitle = autoSelectedLabel ?: "Fastest available exit",
                    onClick = onSelectAuto,
                )
            }
            item { SectionTitle("Manual selection", Modifier.padding(top = 8.dp)) }
            items(servers, key = { it.dto.id }) { server ->
                ServerRow(
                    server = server,
                    selected = selectedId == server.dto.id,
                    onClick = { onSelect(server) },
                )
            }
            item { Spacer(Modifier.height(24.dp)) }
            }
        }
    }
}

@Composable
private fun AutoServerRow(selected: Boolean, subtitle: String, onClick: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(if (selected) ElectricBlue.copy(alpha = 0.14f) else MaterialTheme.colorScheme.surface)
            .border(1.dp, if (selected) ElectricBlue else HairlineBorder, RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
            .padding(16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            Modifier.size(40.dp).clip(CircleShape).background(ElectricBlue.copy(alpha = 0.18f)),
            contentAlignment = Alignment.Center,
        ) { Text("⚡", style = MaterialTheme.typography.titleMedium) }
        Spacer(Modifier.size(14.dp))
        Column(Modifier.weight(1f)) {
            Text("Automatic", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
            Text(subtitle, style = MaterialTheme.typography.bodyMedium, color = TextSecondary)
        }
        if (selected) Pill("SELECTED", ElectricBlue)
    }
}

@Composable
private fun ServerRow(server: ServerUi, selected: Boolean, onClick: () -> Unit) {
    val selectable = server.isSelectable
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(if (selected) ElectricBlue.copy(alpha = 0.14f) else MaterialTheme.colorScheme.surface)
            .border(1.dp, if (selected) ElectricBlue else HairlineBorder, RoundedCornerShape(16.dp))
            .clickable(enabled = selectable, onClick = onClick)
            .padding(16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(server.displayName, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                Spacer(Modifier.size(8.dp))
                StatusDot(
                    when {
                        !selectable -> StatusKind.Bad
                        server.dto.loadPercent >= 80 -> StatusKind.Warn
                        else -> StatusKind.Good
                    },
                )
            }
            Spacer(Modifier.height(3.dp))
            Text(
                "${server.dto.countryCode} · ${server.zone}",
                style = MaterialTheme.typography.bodyMedium,
                color = TextSecondary,
            )
            Spacer(Modifier.height(3.dp))
            Text(
                buildString {
                    append(server.statusLabel)
                    append(" · ")
                    append(if (server.dto.capacity > 0) "${server.dto.peersActive}/${server.dto.capacity} peers" else "capacity unknown")
                },
                style = MaterialTheme.typography.labelSmall,
                color = TextSecondary,
            )
        }
        Column(horizontalAlignment = Alignment.End) {
            Text(
                server.health.latencyMs?.let { "$it ms" } ?: "—",
                style = MaterialTheme.typography.titleMedium,
                color = if (server.health.latencyMs != null) CyanConfirm else TextSecondary,
            )
            Text("latency", style = MaterialTheme.typography.labelSmall, color = TextSecondary)
        }
    }
}
