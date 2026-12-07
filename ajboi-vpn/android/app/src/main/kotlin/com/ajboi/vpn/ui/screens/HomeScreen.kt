package com.ajboi.vpn.ui.screens

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.ajboi.vpn.ui.components.SectionCard
import com.ajboi.vpn.ui.components.SectionTitle
import com.ajboi.vpn.ui.components.StatTile
import com.ajboi.vpn.ui.theme.CyanConfirm
import com.ajboi.vpn.ui.theme.ElectricBlue
import com.ajboi.vpn.ui.theme.ElectricGlow
import com.ajboi.vpn.ui.theme.RoseError
import com.ajboi.vpn.ui.theme.TextSecondary
import com.ajboi.vpn.vpn.VpnMetrics
import com.ajboi.vpn.vpn.VpnState
import com.ajboi.vpn.vpn.formatBytes
import com.ajboi.vpn.vpn.formatDuration
import kotlinx.coroutines.delay

@Composable
fun HomeScreen(
    state: VpnState,
    metrics: VpnMetrics,
    selectedServerLabel: String,
    onToggle: () -> Unit,
    onPickServer: () -> Unit,
) {
    val connected = state is VpnState.Connected
    val busy = state is VpnState.Preparing || state is VpnState.Handshaking ||
        state is VpnState.Reconnecting || state is VpnState.Disconnecting
    val accent by animateColorAsState(
        targetValue = when {
            connected -> CyanConfirm
            state is VpnState.Failed -> RoseError
            busy -> ElectricGlow
            else -> ElectricBlue
        },
        animationSpec = tween<androidx.compose.ui.graphics.Color>(500),
        label = "accent",
    )

    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(connected) {
        while (true) {
            now = System.currentTimeMillis()
            delay(1000)
        }
    }

    Column(
        modifier = Modifier.fillMaxSize().padding(horizontal = 20.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Spacer(Modifier.height(12.dp))

        Text(
            "AJBOI",
            style = MaterialTheme.typography.headlineMedium,
            fontWeight = FontWeight.Black,
            color = MaterialTheme.colorScheme.onBackground,
        )
        Text(
            "V P N",
            style = MaterialTheme.typography.labelSmall,
            color = accent,
        )

        Spacer(Modifier.height(20.dp))

        // Server selector chip
        Row(
            modifier = Modifier
                .clip(CircleShape)
                .background(MaterialTheme.colorScheme.surface)
                .clickable(onClick = onPickServer)
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("◉", color = accent)
            Spacer(Modifier.size(8.dp))
            Text(selectedServerLabel, style = MaterialTheme.typography.labelLarge)
            Spacer(Modifier.size(6.dp))
            Text("›", color = TextSecondary)
        }

        Spacer(Modifier.height(26.dp))

        ConnectOrb(
            accent = accent,
            connected = connected,
            busy = busy,
            onClick = { if (!busy) onToggle() },
        )

        Spacer(Modifier.height(18.dp))

        Text(
            statusHeadline(state),
            style = MaterialTheme.typography.titleLarge,
            color = MaterialTheme.colorScheme.onBackground,
        )
        if (state is VpnState.Connected && !state.exitIpVerified) {
            Spacer(Modifier.height(6.dp))
            Text(
                "Exit IP not yet verified through the tunnel",
                style = MaterialTheme.typography.bodyMedium,
                color = TextSecondary,
            )
        }
        if (state is VpnState.Failed) {
            Spacer(Modifier.height(6.dp))
            Text(
                state.message,
                style = MaterialTheme.typography.bodyMedium,
                color = RoseError,
                textAlign = androidx.compose.ui.text.style.TextAlign.Center,
            )
        }
        if (state is VpnState.Reconnecting) {
            Spacer(Modifier.height(6.dp))
            Text(
                "${state.reason} · attempt ${state.attempt}",
                style = MaterialTheme.typography.bodyMedium,
                color = TextSecondary,
            )
        }

        Spacer(Modifier.height(24.dp))

        SectionCard {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                StatTile("Public IP", (state as? VpnState.Connected)?.publicIp ?: "—")
                StatTile("Original IP", (state as? VpnState.Connected)?.originalIp ?: "—")
            }
            Spacer(Modifier.height(18.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                StatTile(
                    "Duration",
                    if (state is VpnState.Connected) formatDuration(now - state.connectedAt) else "00:00",
                )
                StatTile("Download", "↓ ${formatBytes(metrics.rxBytes)}")
                StatTile("Upload", "↑ ${formatBytes(metrics.txBytes)}")
            }
        }

        Spacer(Modifier.height(14.dp))

        SectionCard {
            SectionTitle("Tunnel")
            InfoRowSafe(if (connected) "WireGuard · ChaCha20-Poly1305" else "WireGuard · idle")
            val v6Carried = (state as? VpnState.Connected)?.ipv6LeakSafe == true
            InfoRowSafe(
                when {
                    v6Carried -> "IPv6 routed through tunnel (::/0)"
                    connected -> "IPv4-only tunnel · this server has no IPv6 block"
                    else -> "IPv6 · idle"
                },
            )
        }
    }
}

@Composable
private fun InfoRowSafe(value: String) {
    Text(value, style = MaterialTheme.typography.bodyMedium, color = TextSecondary)
    Spacer(Modifier.height(6.dp))
}

private fun statusHeadline(state: VpnState): String = when (state) {
    VpnState.Disconnected -> "Not connected"
    VpnState.Disconnecting -> "Disconnecting…"
    is VpnState.Preparing -> "Preparing secure tunnel…"
    is VpnState.Handshaking -> "Negotiating WireGuard handshake…"
    is VpnState.Connected -> if (state.exitIpVerified) "Connected" else "Connected — verifying exit IP"
    is VpnState.Reconnecting -> "Reconnecting…"
    is VpnState.Failed -> "Connection failed"
}

/**
 * The connect control. The ring animation only runs while a real operation is in progress
 * (preparing / handshaking / reconnecting) and the inner glow only appears once the tunnel
 * is verified. Nothing here is a decorative "fake loading" animation.
 */
@Composable
private fun ConnectOrb(accent: Color, connected: Boolean, busy: Boolean, onClick: () -> Unit) {
    val transition = rememberInfiniteTransition(label = "orb")
    val pulse by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(1600, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Restart,
        ),
        label = "pulse",
    )
    val breathe by transition.animateFloat(
        initialValue = 0.94f,
        targetValue = 1.02f,
        animationSpec = infiniteRepeatable(tween(2200, easing = FastOutSlowInEasing), RepeatMode.Reverse),
        label = "breathe",
    )

    Box(contentAlignment = Alignment.Center, modifier = Modifier.size(236.dp)) {
        Canvas(Modifier.fillMaxSize()) {
            val center = Offset(size.width / 2f, size.height / 2f)
            val baseRadius = size.minDimension / 2f - 6.dp.toPx()

            // Static outer ring
            drawCircle(
                color = accent.copy(alpha = 0.16f),
                radius = baseRadius,
                center = center,
                style = Stroke(width = 1.5.dp.toPx()),
            )

            if (busy) {
                // Sweeping arc: honest indeterminate indicator tied to real work.
                drawArc(
                    color = accent,
                    startAngle = pulse * 360f,
                    sweepAngle = 96f,
                    useCenter = false,
                    topLeft = Offset(center.x - baseRadius, center.y - baseRadius),
                    size = Size(baseRadius * 2, baseRadius * 2),
                    style = Stroke(width = 3.dp.toPx(), cap = StrokeCap.Round),
                )
            }

            val glowRadius = baseRadius * (if (connected) breathe else 0.82f)
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(accent.copy(alpha = if (connected) 0.42f else 0.18f), Color.Transparent),
                    center = center,
                    radius = glowRadius,
                ),
                radius = glowRadius,
                center = center,
            )
            drawCircle(color = accent.copy(alpha = 0.30f), radius = glowRadius * 0.72f, center = center)
        }

        Button(
            onClick = onClick,
            modifier = Modifier.size(150.dp),
            shape = CircleShape,
            colors = ButtonDefaults.buttonColors(
                containerColor = if (connected) MaterialTheme.colorScheme.surface else accent,
                contentColor = if (connected) accent else Color.White,
            ),
            elevation = ButtonDefaults.buttonElevation(defaultElevation = 0.dp),
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(
                    if (connected) "STOP" else if (busy) "…" else "CONNECT",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                )
                if (!connected && !busy) {
                    Text("secure", style = MaterialTheme.typography.labelSmall)
                }
            }
        }
    }
}
