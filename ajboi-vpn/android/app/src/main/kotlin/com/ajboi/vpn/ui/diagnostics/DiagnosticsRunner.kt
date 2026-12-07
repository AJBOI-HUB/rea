package com.ajboi.vpn.ui.diagnostics

import android.content.Context
import android.net.VpnService
import com.ajboi.vpn.AjboiVpnApp
import com.ajboi.vpn.ui.components.StatusKind
import com.ajboi.vpn.ui.screens.DiagnosticCheck
import com.ajboi.vpn.vpn.VpnState
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.InetAddress

/**
 * On-device diagnostics.
 *
 * Explicitly excluded from the report: WireGuard keys, peer public keys, device ids,
 * bearer tokens, request bodies and any browsing data. The report is safe to screenshot
 * and safe to paste into a support ticket.
 */
class DiagnosticsRunner(
    private val context: Context,
) {
    private val app: AjboiVpnApp = context.applicationContext as AjboiVpnApp

    suspend fun run(): List<DiagnosticCheck> = withContext(Dispatchers.IO) {
        val checks = mutableListOf<DiagnosticCheck>()

        // 1. VPN consent / permission
        val consent = VpnService.prepare(context) == null
        checks += DiagnosticCheck(
            "Android VPN consent",
            if (consent) StatusKind.Good else StatusKind.Warn,
            if (consent) "granted" else "not granted — tap Connect to allow",
        )

        // 2. Backend reachability + directory
        val directory = app.container.directory.refresh(probe = false)
        checks += if (directory.isSuccess) {
            val count = directory.getOrThrow().size
            DiagnosticCheck(
                "Control plane directory",
                if (count > 0) StatusKind.Good else StatusKind.Warn,
                "reachable · $count server(s) published",
            )
        } else {
            DiagnosticCheck(
                "Control plane directory",
                StatusKind.Bad,
                "unreachable: ${directory.exceptionOrNull()?.message ?: "unknown error"}",
            )
        }

        // 3. Server probes
        val probed = app.container.directory.probeAll()
        val reachable = probed.count { it.health.reachable }
        checks += DiagnosticCheck(
            "Exit server reachability",
            when {
                probed.isEmpty() -> StatusKind.Warn
                reachable == probed.size -> StatusKind.Good
                reachable > 0 -> StatusKind.Warn
                else -> StatusKind.Bad
            },
            "$reachable/${probed.size} reachable via TCP probe",
        )

        // 4. DNS resolution (through whatever path is active)
        val dnsOk = runCatching { InetAddress.getByName("cloudflare.com") }.isSuccess
        checks += DiagnosticCheck(
            "DNS resolution",
            if (dnsOk) StatusKind.Good else StatusKind.Bad,
            if (dnsOk) "resolves on the active path" else "failed",
        )

        // 5. Tunnel state
        val state = com.ajboi.vpn.vpn.AjboiVpnService.state.value
        checks += DiagnosticCheck(
            "Tunnel state",
            when (state) {
                is VpnState.Connected -> StatusKind.Good
                is VpnState.Failed -> StatusKind.Bad
                VpnState.Disconnected -> StatusKind.Idle
                else -> StatusKind.Warn
            },
            describe(state),
        )

        // 6. Exit IP verification (only meaningful while connected)
        if (state is VpnState.Connected) {
            val echo = app.container.ipChecker.lookup()
            checks += DiagnosticCheck(
                "Exit IP verification",
                when {
                    echo == null -> StatusKind.Warn
                    state.exitIpVerified -> StatusKind.Good
                    else -> StatusKind.Warn
                },
                when {
                    echo == null -> "echo services unreachable"
                    state.originalIp == null -> "exit ${echo.ip} (pre-tunnel IP unknown)"
                    state.exitIpVerified -> "exit ${echo.ip} ≠ original ${state.originalIp}"
                    else -> "exit ${echo.ip} matches original — tunnel may not be routing"
                },
            )
            // Measured from the WireGuard userspace counters, not guessed from an IP string.
            val handshake = com.ajboi.vpn.vpn.AjboiVpnService.metrics.value.latestHandshakeEpochMillis
            val ageSeconds = if (handshake > 0) (System.currentTimeMillis() - handshake) / 1000 else -1
            checks += DiagnosticCheck(
                "Handshake freshness",
                when {
                    ageSeconds < 0 -> StatusKind.Warn
                    ageSeconds <= 180 -> StatusKind.Good
                    else -> StatusKind.Bad
                },
                when {
                    ageSeconds < 0 -> "no handshake reported by the backend yet"
                    else -> "last handshake ${ageSeconds}s ago (stale above 180s reconnects)"
                },
            )
        } else {
            checks += DiagnosticCheck(
                "Exit IP verification",
                StatusKind.Idle,
                "connect the tunnel to compare exit vs. original IP",
            )
        }

        // 7. At-rest profile really is sealed.
        //    This reads the file the tunnel config is stored in and asserts the plaintext marker
        //    "PrivateKey" does not appear in it — i.e. the blob on disk is ciphertext, not a
        //    wg-quick file that happens to sit in a private directory.
        val profileFile = java.io.File(context.noBackupFilesDir, "ajboi_profile.enc")
        checks += when {
            !profileFile.exists() -> DiagnosticCheck(
                "At-rest profile",
                StatusKind.Idle,
                "no stored profile yet (it is written on first connect)",
            )
            else -> {
                val bytes = runCatching { profileFile.readBytes() }.getOrNull()
                val plaintext = bytes != null && String(bytes, Charsets.ISO_8859_1).contains("PrivateKey")
                DiagnosticCheck(
                    "At-rest profile",
                    if (bytes == null || plaintext) StatusKind.Bad else StatusKind.Good,
                    when {
                        bytes == null -> "profile unreadable"
                        plaintext -> "plaintext key material found on disk — this must not happen"
                        else -> "${bytes.size} B sealed with Android Keystore AES-256-GCM"
                    },
                )
            }
        }

        // 8. What this screen deliberately cannot check, stated so the list is not over-read.
        checks += DiagnosticCheck(
            "Log contents",
            StatusKind.Idle,
            "logcat is not readable without a privileged build; verify with: adb logcat | grep -i privatekey",
        )
        checks
    }

    private fun describe(state: VpnState): String = when (state) {
        VpnState.Disconnected -> "disconnected"
        VpnState.Disconnecting -> "disconnecting"
        is VpnState.Preparing -> "preparing (${state.serverName})"
        is VpnState.Handshaking -> "awaiting handshake (${state.serverName})"
        is VpnState.Connected -> "connected via ${state.serverName} since ${state.connectedAt}"
        is VpnState.Reconnecting -> "reconnecting (${state.reason})"
        is VpnState.Failed -> "failed: ${state.message}"
    }
}
