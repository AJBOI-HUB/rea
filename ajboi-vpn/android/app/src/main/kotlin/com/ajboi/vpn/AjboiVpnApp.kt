package com.ajboi.vpn

import android.app.Application
import com.ajboi.vpn.data.DeviceIdentityStore
import com.ajboi.vpn.data.SecureConfigStore
import com.ajboi.vpn.data.SettingsStore
import com.ajboi.vpn.net.AjboiApi
import com.ajboi.vpn.net.PublicIpChecker
import com.ajboi.vpn.servers.NetworkMonitor
import com.ajboi.vpn.servers.ServerDirectory

/**
 * Application entry point. Holds the process-wide object graph.
 *
 * AJBOI VPN deliberately ships without an analytics SDK, crash reporter or ad network:
 * the object graph is small and everything the app stores is either a user preference
 * or an AES-GCM encrypted WireGuard profile.
 */
class AjboiVpnApp : Application() {

    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
    }
}

/**
 * Thin adapter so callers can ask "is this install registered?" without knowing how the
 * flag is persisted. Keeps the VPN service readable.
 */
class RegistrationService(
    private val settings: SettingsStore,
    private val identity: DeviceIdentityStore,
) {
    suspend fun isRegistered(deviceId: String): Boolean = settings.isDeviceRegistered(deviceId)
    suspend fun markRegistered(deviceId: String) = settings.markDeviceRegistered(deviceId)
    fun ensureIdentity() = identity.ensure()
}

class AppContainer(app: Application) {
    val settings = SettingsStore(app)
    val secureStore = SecureConfigStore(app)
    val identity = DeviceIdentityStore(app)
    val registration = RegistrationService(settings, identity)
    // Cleartext to a developer's machine is permitted only in debug builds.
    val api = AjboiApi(BuildConfig.API_BASE_URL, allowPrivateCleartext = BuildConfig.DEBUG)
    val directory = ServerDirectory(api, settings, app.filesDir)
    val ipChecker = PublicIpChecker()
    val network = NetworkMonitor(app)
}
