package com.ajboi.vpn.vpn

/**
 * The only states the UI may render. There is deliberately no generic "connecting" spinner
 * with a fake progress value: every transition is caused by a real backend event.
 */
sealed interface VpnState {
    /** No tunnel, no session. */
    data object Disconnected : VpnState

    /** Tunnel teardown or permission request in progress. */
    data object Disconnecting : VpnState

    /** VPN permission granted; peer config requested from control plane. */
    data class Preparing(val serverName: String) : VpnState

    /** WireGuard interface up, waiting for the first successful handshake. */
    data class Handshaking(val serverName: String, val startedAt: Long) : VpnState

    /**
     * Handshake confirmed. [publicIp] is only non-null after an echo request travelled
     * through the tunnel; until then the UI shows "waiting for exit IP".
     */
    data class Connected(
        val serverName: String,
        val serverId: String,
        val connectedAt: Long,
        val publicIp: String?,
        val originalIp: String?,
        val exitIpVerified: Boolean,
        val ipv6LeakSafe: Boolean,
    ) : VpnState

    /** An established tunnel dropped and we are retrying per policy. */
    data class Reconnecting(val serverName: String, val attempt: Int, val reason: String) : VpnState

    /** Terminal error with an actionable message. */
    data class Failed(val message: String, val retryable: Boolean = true) : VpnState
}

data class VpnMetrics(
    val rxBytes: Long = 0,
    val txBytes: Long = 0,
    val latestHandshakeEpochMillis: Long = 0,
)

fun formatBytes(bytes: Long): String {
    if (bytes < 1024) return "$bytes B"
    val units = arrayOf("KB", "MB", "GB", "TB")
    var value = bytes.toDouble() / 1024.0
    var unit = 0
    while (value >= 1024.0 && unit < units.size - 1) {
        value /= 1024.0
        unit++
    }
    return String.format(java.util.Locale.US, "%.2f %s", value, units[unit])
}

fun formatDuration(ms: Long): String {
    val totalSeconds = (ms / 1000).coerceAtLeast(0)
    val h = totalSeconds / 3600
    val m = (totalSeconds % 3600) / 60
    val s = totalSeconds % 60
    return if (h > 0) String.format(java.util.Locale.US, "%d:%02d:%02d", h, m, s)
    else String.format(java.util.Locale.US, "%02d:%02d", m, s)
}
