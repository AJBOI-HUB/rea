package com.ajboi.vpn.vpn

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.VpnService
import android.os.Build
import android.os.SystemClock
import android.util.Log
import com.ajboi.vpn.AjboiVpnApp
import com.ajboi.vpn.BuildConfig
import com.ajboi.vpn.R
import com.ajboi.vpn.data.WireGuardProfile
import com.ajboi.vpn.net.ApiException
import com.ajboi.vpn.net.PeerRequest
import com.ajboi.vpn.net.PublicIpChecker
import com.ajboi.vpn.net.RegisterDeviceRequest
import com.ajboi.vpn.ui.MainActivity
import com.wireguard.android.backend.Backend
import com.wireguard.android.backend.GoBackend
import com.wireguard.android.backend.Tunnel
import com.wireguard.config.Config
import com.wireguard.crypto.Key
import com.wireguard.crypto.KeyPair
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import java.io.ByteArrayInputStream
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Foreground service that owns the real WireGuard tunnel.
 *
 * Design rules enforced here:
 *  - The tunnel is only reported CONNECTED after the WireGuard backend reports a live
 *    interface AND `getStatistics()` shows a handshake no older than [HANDSHAKE_FRESH_MS].
 *  - The public IP is fetched through the tunnel and cross-checked against the pre-tunnel IP.
 *  - Reconnection is scheduled with backoff and cancelled the moment the user disconnects.
 *  - Peer private keys exist only in memory + the encrypted store; they are never logged.
 */
class AjboiVpnService : VpnService() {

    private val scope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private lateinit var backend: Backend
    private var tunnel: AjboiTunnel? = null
    private var connectJob: Job? = null
    private var monitorJob: Job? = null
    private var reconnectAttempt = 0
    private val userWantsVpn = AtomicBoolean(false)

    /**
     * Set when a reconnect (manual or auto) is in flight. A plain STOP that is not
     * user-initiated must NOT overwrite the Reconnecting state with Disconnected.
     */
    private val reconnectInFlight = AtomicBoolean(false)

    @Volatile private var originalIp: String? = null
    @Volatile private var activeServerName: String? = null
    @Volatile private var activeServerId: String? = null
    @Volatile private var activeConfigId: String? = null

    private val app: AjboiVpnApp get() = applicationContext as AjboiVpnApp

    override fun onCreate() {
        super.onCreate()
        backend = GoBackend(this)
        createNotificationChannel()
        _state.value = VpnState.Disconnected
        observeUnderlyingNetwork()
    }

    /**
     * Wi-Fi <-> mobile data handover handling.
     *
     * The userspace WireGuard socket keeps sending from a dead interface after a handover.
     * When the user has network-switching enabled we re-establish the tunnel on the new
     * transport instead of waiting for the stale-handshake detector.
     */
    private fun observeUnderlyingNetwork() {
        scope.launch {
            var previous: com.ajboi.vpn.servers.UnderlyingNetwork? = null
            app.container.network.changes().collect { current ->
                val last = previous
                previous = current
                // Only a handover *into* a usable transport counts. Reacting while the device is
                // briefly offline would tear down a tunnel that is about to recover on its own.
                val switched = last != null &&
                    current.available &&
                    (last.wifi != current.wifi || last.cellular != current.cellular)
                val healthy = userWantsVpn.get() && _state.value is VpnState.Connected
                if (switched && healthy && !reconnectInFlight.get()) {
                    val enabled = app.container.settings.networkSwitching().first()
                    if (enabled) {
                        Log.i(TAG, "Underlying network changed; re-establishing tunnel")
                        reconnectInFlight.set(true)
                        _state.value = VpnState.Reconnecting(activeServerName ?: "Automatic", ++reconnectAttempt, getString(R.string.reason_network_switch))
                        teardownNow(callBackend = true)
                        runCatching { releaseCurrentPeer() }
                        connectWithRetry()
                        reconnectInFlight.set(false)
                    }
                }
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action ?: ACTION_START) {
            ACTION_START -> {
                reconnectInFlight.set(false)
                startTunnel()
            }
            ACTION_STOP -> {
                reconnectInFlight.set(false)
                scope.launch { stopTunnel() }
            }
            ACTION_RECONNECT -> {
                scope.launch { reconnectNow() }
            }
        }
        return START_STICKY
    }

    override fun onRevoke() {
        // The OS (or another VPN app / always-on policy) revoked our tunnel.
        Log.w(TAG, "VPN permission revoked by system")
        userWantsVpn.set(false)
        // Synchronous on purpose: the process is going away, so a coroutine launched here may
        // never run and the tunnel would be left half-open.
        teardownNow(callBackend = false)
        stopSelf()
    }

    override fun onDestroy() {
        userWantsVpn.set(false)
        teardownNow(callBackend = true)
        scope.cancel()
        super.onDestroy()
    }

    /* ----------------------------- public actions ----------------------------- */

    private fun startTunnel() {
        if (userWantsVpn.get() && _state.value is VpnState.Connected) {
            Log.d(TAG, "start ignored: already connected")
            return
        }
        userWantsVpn.set(true)
        reconnectAttempt = 0
        ensureForeground(getString(R.string.notif_preparing))
        connectJob?.cancel()
        connectJob = scope.launch { connectWithRetry() }
    }

    private suspend fun stopTunnel() {
        userWantsVpn.set(false)
        connectJob?.cancel()
        monitorJob?.cancel()
        _state.value = VpnState.Disconnecting
        teardownNow(callBackend = true)
        runCatching { releaseCurrentPeer() }
        stopForegroundIfPossible()
        stopSelf()
    }

    private suspend fun reconnectNow() {
        if (!userWantsVpn.get()) return
        connectJob?.cancel()
        reconnectInFlight.set(true)
        monitorJob?.cancel()
        _state.value = VpnState.Reconnecting(activeServerName ?: "Automatic", ++reconnectAttempt, getString(R.string.reason_manual_reconnect))
        teardownNow(callBackend = true)
        runCatching { releaseCurrentPeer() }
        connectWithRetry()
        reconnectInFlight.set(false)
    }

    /* ------------------------------ connect flow ------------------------------ */

    /**
     * A failure that retrying cannot fix: no VPN consent, an empty directory, a rejected
     * device token, or a malformed server response. Retrying those just spins the notification.
     */
    private class TerminalConnectException(
        message: String,
        val retryable: Boolean = false,
    ) : Exception(message)

    private suspend fun connectWithRetry() {
        val autoReconnect = app.container.settings.autoReconnect().first()
        while (userWantsVpn.get()) {
            val result = runCatching { attemptConnect() }
            if (result.isSuccess && _state.value is VpnState.Connected) return
            val failure = result.exceptionOrNull()
            val message = (failure as? ApiException)?.message ?: failure?.message ?: "Could not establish a tunnel"
            if (failure is TerminalConnectException) {
                _state.value = VpnState.Failed(message, retryable = failure.retryable)
                stopForegroundIfPossible()
                return
            }
            if (!autoReconnect || !userWantsVpn.get()) {
                _state.value = VpnState.Failed(message, retryable = true)
                stopForegroundIfPossible()
                return
            }
            reconnectAttempt++
            _state.value = VpnState.Reconnecting(activeServerName ?: "Automatic", reconnectAttempt, message)
            updateNotification(getString(R.string.notif_reconnecting, reconnectAttempt))
            val delayMs = backoffMillis(reconnectAttempt)
            delay(delayMs)
        }
    }

    private suspend fun attemptConnect() {
        _state.value = VpnState.Preparing(activeServerName ?: "Automatic")

        if (VpnService.prepare(this) != null) {
            // VPN consent is a user action; a service cannot show the system dialog.
            // Fail terminally so the retry loop does not spin, and leave a state the UI can act
            // on (it re-requests consent from the activity when it sees a retryable failure).
            _state.value = VpnState.Failed(getString(R.string.error_vpn_permission_needed), retryable = true)
            userWantsVpn.set(false)
            stopForegroundIfPossible()
            stopSelf()
            throw TerminalConnectException(getString(R.string.error_vpn_permission_needed), retryable = true)
        }

        if (app.container.directory.servers.value.isEmpty()) {
            runCatching { app.container.directory.refresh(probe = false) }
        }
        val server = app.container.directory.resolveSelected()
            ?: throw TerminalConnectException(getString(R.string.error_no_servers))

        activeServerName = server.displayName
        activeServerId = server.dto.id
        _state.value = VpnState.Preparing(server.zone)

        val issued = obtainProfile(server.dto.id)
        val profile = issued.profile
        activeConfigId = issued.configId
        app.container.secureStore.save(profile)

        // Capture the real pre-tunnel IP for the before/after comparison.
        originalIp = app.container.ipChecker.lookup()?.ip

        val config = buildWireGuardConfig(profile)
        _state.value = VpnState.Handshaking(server.zone, SystemClock.elapsedRealtime())

        val t = AjboiTunnel(TUNNEL_NAME)
        tunnel = t
        backend.setState(t, Tunnel.State.UP, config)

        val verified = awaitHandshake(t)
        if (!verified) {
            teardownNow(callBackend = true)
            throw IllegalStateException(getString(R.string.error_handshake_timeout))
        }

        ensureForeground(getString(R.string.notif_connected, server.zone))
        val ipEcho = app.container.ipChecker.lookup()
        val exitVerified = ipEcho != null && app.container.ipChecker.exitChanged(originalIp, ipEcho)
        _state.value = VpnState.Connected(
            serverName = server.displayName,
            serverId = server.dto.id,
            connectedAt = System.currentTimeMillis(),
            publicIp = ipEcho?.ip,
            originalIp = originalIp,
            exitIpVerified = exitVerified,
            // True only when the tunnel actually carries ::/0 and owns a v6 address for this peer.
            ipv6LeakSafe = VpnState.ipv6CarriedInTunnel(profile),
        )
        reconnectAttempt = 0
        startMonitor(t, server.displayName)
    }

    /**
     * Wait for a real WireGuard handshake: the userspace peer must report traffic or a
     * handshake timestamp. This is the authoritative "the tunnel is actually working" test.
     */
    private suspend fun awaitHandshake(t: AjboiTunnel, timeoutMs: Long = HANDSHAKE_TIMEOUT_MS): Boolean {
        val deadline = SystemClock.elapsedRealtime() + timeoutMs
        while (SystemClock.elapsedRealtime() < deadline) {
            if (!userWantsVpn.get()) return false
            if (backend.getState(t) != Tunnel.State.UP) return false
            val stats = runCatching { backend.getStatistics(t) }.getOrNull()
            val handshake = stats?.peers()?.firstNotNullOfOrNull { stats.peer(it)?.latestHandshakeEpochMillis } ?: 0L
            val fresh = handshake > 0 && System.currentTimeMillis() - handshake < HANDSHAKE_FRESH_MS
            if (fresh && stats != null && (stats.totalRx() > 0 || stats.totalTx() > 0)) return true
            delay(POLL_MS)
        }
        return false
    }

    private fun startMonitor(t: AjboiTunnel, serverName: String) {
        monitorJob?.cancel()
        monitorJob = scope.launch {
            var lastHandshake = 0L
            while (userWantsVpn.get()) {
                delay(MONITOR_MS)
                val stats = runCatching { backend.getStatistics(t) }.getOrNull() ?: continue
                _metrics.value = VpnMetrics(
                    rxBytes = stats.totalRx(),
                    txBytes = stats.totalTx(),
                    latestHandshakeEpochMillis = stats.peers().firstNotNullOfOrNull { stats.peer(it)?.latestHandshakeEpochMillis } ?: 0L,
                )
                val handshake = _metrics.value.latestHandshakeEpochMillis
                if (handshake > 0) lastHandshake = handshake
                val stale = lastHandshake > 0 && System.currentTimeMillis() - lastHandshake > STALE_HANDSHAKE_MS
                if (backend.getState(t) != Tunnel.State.UP || stale) {
                    reconnectInFlight.set(true)
                    _state.value = VpnState.Reconnecting(serverName, ++reconnectAttempt, getString(R.string.error_tunnel_dropped))
                    teardownNow(callBackend = true)
                    runCatching { releaseCurrentPeer() }
                    if (!app.container.settings.autoReconnect().first()) {
                        _state.value = VpnState.Failed(getString(R.string.error_tunnel_dropped), retryable = true)
                        userWantsVpn.set(false)
                        stopForegroundIfPossible()
                    } else {
                        connectWithRetry()
                    }
                    reconnectInFlight.set(false)
                    return@launch
                }
                // Counters are shown in the app; the notification only carries state.
            }
        }
    }

    /* ------------------------------- teardown -------------------------------- */

    /**
     * Bring the tunnel down without suspending, so lifecycle callbacks (which cannot await)
     * still leave the backend in a consistent DOWN state.
     */
    private fun teardownNow(callBackend: Boolean) {
        monitorJob?.cancel()
        val t = tunnel
        tunnel = null
        if (t != null) {
            runCatching { t.onStateChange(Tunnel.State.DOWN) }
            if (callBackend) runCatching { backend.setState(t, Tunnel.State.DOWN, null) }
        }
        _metrics.value = VpnMetrics()
        val reconnectPending = reconnectInFlight.get() || _state.value is VpnState.Reconnecting
        if (!reconnectPending) _state.value = VpnState.Disconnected
    }

    /**
     * Revoke the peer server-side so the address is returned to the pool. Best effort:
     * a failure here never blocks the user's disconnect.
     */
    private suspend fun releaseCurrentPeer() {
        val configId = activeConfigId ?: return
        activeConfigId = null
        runCatching {
            app.container.api.releasePeer(configId, deviceToken())
        }
    }

    /* ------------------------------- helpers -------------------------------- */

    /**
     * Returns the bearer token for this install, registering the device on first use.
     * The token is a random 256-bit secret held in keystore-sealed storage.
     */
    private suspend fun deviceToken(): String {
        app.container.identity.ensure()
        var identity = app.container.identity.current()
            ?: app.container.identity.ensure()
        val registered = app.container.registration.isRegistered(identity.deviceId)
        if (!registered) {
            try {
                val response = app.container.api.registerDevice(
                    RegisterDeviceRequest(
                        deviceToken = identity.token,
                        appVersion = BuildConfig.VERSION_NAME,
                        platform = "android",
                    ),
                )
                check(app.container.api.validateRegistration(response, identity.token)) {
                    "control plane returned a different device token"
                }
                app.container.registration.markRegistered(identity.deviceId)
            } catch (e: ApiException) {
                if (e.statusCode == 409 || e.statusCode == 401) {
                    // Token rejected/expired: rotate and re-register once.
                    identity = app.container.identity.rotate()
                    app.container.api.registerDevice(
                        RegisterDeviceRequest(
                            deviceToken = identity.token,
                            appVersion = BuildConfig.VERSION_NAME,
                            platform = "android",
                        ),
                    )
                    app.container.registration.markRegistered(identity.deviceId)
                } else {
                    throw e
                }
            }
        }
        return identity.token
    }

    private data class IssuedProfile(val profile: WireGuardProfile, val configId: String)

    private suspend fun obtainProfile(serverId: String): IssuedProfile {
        val keyPair = KeyPair()
        val publicKey = keyPair.publicKey.toBase64()
        val privateKey = keyPair.privateKey.toBase64()
        val token = deviceToken()
        val response = app.container.api.requestPeer(
            PeerRequest(serverId = serverId, publicKey = publicKey),
            deviceToken = token,
        )
        // The server echoes the interface it allocated; the private key never leaves the device.
        check(response.peerPublicKey.isNotBlank()) { "server returned an empty peer key" }
        Key.fromBase64(response.peerPublicKey) // validate before persisting
        check(response.privateKey.isBlank() || response.privateKey == privateKey) {
            "control plane must not return a private key"
        }
        val profile = WireGuardProfile(
            serverId = serverId,
            interfaceAddress = response.interfaceAddress,
            interfaceAddressV6 = response.interfaceAddressV6,
            privateKeyBase64 = privateKey,
            peerPublicKeyBase64 = response.peerPublicKey,
            presharedKeyBase64 = response.presharedKey,
            endpoint = response.endpoint,
            // Never invent ::/0. A server that does not hand out an IPv6 address may not be able
            // to route it, and silently claiming dual-stack would be a false leak-safety claim.
            allowedIps = response.allowedIps.ifEmpty {
                listOfNotNull("0.0.0.0/0", "::/0".takeIf { response.interfaceAddressV6 != null })
            },
            dnsServers = response.dns,
            mtu = response.mtu,
            persistentKeepalive = response.persistentKeepalive,
            issuedAtEpochSeconds = response.issuedAt,
            expiresAtEpochSeconds = response.expiresAt,
        )
        return IssuedProfile(profile, response.configId)
    }

    private fun buildWireGuardConfig(profile: WireGuardProfile): Config =
        Config.parse(ByteArrayInputStream(profile.toWgQuickConfig().toByteArray()))

    private fun backoffMillis(attempt: Int): Long {
        val base = 2_000L shl (attempt - 1).coerceIn(0, 5)
        return base.coerceAtMost(60_000L)
    }

    /* ---------------------------- notifications ----------------------------- */

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                getString(R.string.notif_channel_name),
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = getString(R.string.notif_channel_desc)
                setShowBadge(false)
            }
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    private fun buildNotification(text: String): Notification {
        val open = PendingIntent.getActivity(
            this, 0,
            Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val disconnect = PendingIntent.getService(
            this, 1,
            Intent(this, AjboiVpnService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, CHANNEL_ID)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }
        return builder
            .setContentTitle(getString(R.string.app_name))
            .setContentText(text)
            .setSmallIcon(R.drawable.ic_stat_shield)
            .setContentIntent(open)
            .addAction(Notification.Action.Builder(
                android.graphics.drawable.Icon.createWithResource(this, R.drawable.ic_stat_shield),
                getString(R.string.action_disconnect),
                disconnect,
            ).build())
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_SERVICE)
            .build()
    }

    private fun ensureForeground(text: String) {
        val notification = buildNotification(text)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun updateNotification(text: String) {
        val nm = getSystemService(NotificationManager::class.java)
        runCatching { nm.notify(NOTIFICATION_ID, buildNotification(text)) }
    }

    private fun stopForegroundIfPossible() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
        }
    }

    /** Tunnel identity handed to the WireGuard backend. */
    class AjboiTunnel(private val id: String) : Tunnel {
        override fun getName(): String = id
        override fun onStateChange(newState: Tunnel.State) = Unit
    }

    companion object {
        private const val TAG = "AjboiVpnService"
        const val CHANNEL_ID = "ajboi_vpn_status"
        const val NOTIFICATION_ID = 1001
        const val TUNNEL_NAME = "ajboi0"
        const val ACTION_START = "com.ajboi.vpn.START"
        const val ACTION_STOP = "com.ajboi.vpn.STOP"
        const val ACTION_RECONNECT = "com.ajboi.vpn.RECONNECT"

        const val HANDSHAKE_TIMEOUT_MS = 25_000L
        const val HANDSHAKE_FRESH_MS = 180_000L
        const val STALE_HANDSHAKE_MS = 180_000L
        const val POLL_MS = 500L
        const val MONITOR_MS = 3_000L

        private val _state = MutableStateFlow<VpnState>(VpnState.Disconnected)
        val state: StateFlow<VpnState> = _state.asStateFlow()

        private val _metrics = MutableStateFlow(VpnMetrics())
        val metrics: StateFlow<VpnMetrics> = _metrics.asStateFlow()

        fun start(context: android.content.Context) {
            val intent = Intent(context, AjboiVpnService::class.java).setAction(ACTION_START)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent)
            else context.startService(intent)
        }

        fun stop(context: android.content.Context) {
            context.startService(Intent(context, AjboiVpnService::class.java).setAction(ACTION_STOP))
        }

        fun reconnect(context: android.content.Context) {
            context.startService(Intent(context, AjboiVpnService::class.java).setAction(ACTION_RECONNECT))
        }
    }
}
