package com.ajboi.vpn.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import com.ajboi.vpn.ui.components.SectionCard
import com.ajboi.vpn.ui.components.SectionTitle
import com.ajboi.vpn.ui.components.StatusDot
import com.ajboi.vpn.ui.components.StatusKind
import com.ajboi.vpn.ui.theme.TextSecondary

data class DiagnosticCheck(val label: String, val kind: StatusKind, val detail: String)

@Composable
fun DiagnosticsScreen(
    checks: List<DiagnosticCheck>,
    running: Boolean,
    onRun: () -> Unit,
    onBack: () -> Unit,
) {
    Column(
        Modifier
            .padding(horizontal = 20.dp)
            .verticalScroll(rememberScrollState()),
    ) {
        Text("‹ Back", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary,
            modifier = Modifier.clickable(onClick = onBack))
        Spacer(Modifier.height(8.dp))
        Text("Diagnostics", style = MaterialTheme.typography.headlineMedium)
        Spacer(Modifier.height(6.dp))
        Text(
            "Local checks run on this device. No traffic content, key material or identifiers are included in the report.",
            style = MaterialTheme.typography.bodyMedium,
            color = TextSecondary,
        )
        Spacer(Modifier.height(14.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (running) {
                CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
            }
            Text(
                if (running) "Running checks…" else "Tap to run checks",
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.primary,
                modifier = Modifier.padding(start = 8.dp),
            )
        }
        Spacer(Modifier.height(8.dp))
        androidx.compose.material3.OutlinedButton(onClick = onRun, enabled = !running, modifier = Modifier.fillMaxWidth()) {
            Text(if (running) "Running…" else "Run diagnostics")
        }

        Spacer(Modifier.height(16.dp))
        SectionCard {
            SectionTitle("Results")
            if (checks.isEmpty()) {
                Text("No checks yet.", style = MaterialTheme.typography.bodyMedium, color = TextSecondary)
            }
            checks.forEach { check ->
                Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    StatusDot(check.kind)
                    Column(Modifier.padding(start = 10.dp)) {
                        Text(check.label, style = MaterialTheme.typography.titleMedium)
                        Text(
                            check.detail,
                            style = MaterialTheme.typography.bodyMedium,
                            color = TextSecondary,
                            fontFamily = FontFamily.Monospace,
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(24.dp))
    }
}
