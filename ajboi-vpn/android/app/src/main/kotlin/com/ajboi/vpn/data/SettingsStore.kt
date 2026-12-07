package com.ajboi.vpn.data

import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.distinctUntilChanged

/**
 * Non-sensitive user preferences.
 *
 * Deliberately backed by the platform [SharedPreferences] rather than DataStore or a Room
 * database: the entire state is ten scalars, the VPN service and the UI both read it from one
 * process, and Android already persists and atomically commits it. Fewer moving parts inside a
 * component that holds a tunnel open is a security benefit, not a shortcut.
 *
 * Nothing stored here identifies a person or records activity. There is intentionally no
 * browsing history, no per-connection log, no server history and no device fingerprint —
 * only the handful of booleans the Settings screen shows, the last chosen server id, and the id
 * of the install's own registration so the app can skip a redundant re-registration.
 *
 * Reads are exposed as [Flow]s backed by a registered preference listener, so a switch flipped in
 * Settings takes effect in the running tunnel without the service polling.
 */
class SettingsStore(context: Context) {

    private val prefs: SharedPreferences =
        context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    private object Keys {
        const val THEME = "theme"                       // dark | light | system
        const val AUTO_CONNECT = "auto_connect"
        const val AUTO_RECONNECT = "auto_reconnect"
        const val NOTIFICATIONS = "notifications"
        const val NETWORK_SWITCHING = "network_switching"
        const val KILL_SWITCH = "kill_switch"
        const val SERVER_ID = "server_id"               // "auto" or a server id
        const val LAST_SERVER_NAME = "last_server_name"
        const val REGISTERED_DEVICE = "registered_device"
    }

    fun theme(): Flow<String> = pref(Keys.THEME, "dark")

    fun autoConnect(): Flow<Boolean> = pref(Keys.AUTO_CONNECT, false)

    fun autoReconnect(): Flow<Boolean> = pref(Keys.AUTO_RECONNECT, true)

    fun notifications(): Flow<Boolean> = pref(Keys.NOTIFICATIONS, true)

    fun networkSwitching(): Flow<Boolean> = pref(Keys.NETWORK_SWITCHING, true)

    fun killSwitch(): Flow<Boolean> = pref(Keys.KILL_SWITCH, false)

    fun selectedServerId(): Flow<String> = pref(Keys.SERVER_ID, AUTO)

    fun lastServerName(): Flow<String> = pref(Keys.LAST_SERVER_NAME, "")

    fun themeNow(): String = prefs.getString(Keys.THEME, "dark") ?: "dark"

    fun selectedServerIdNow(): String = prefs.getString(Keys.SERVER_ID, AUTO) ?: AUTO

    fun networkSwitchingNow(): Boolean = prefs.getBoolean(Keys.NETWORK_SWITCHING, true)

    fun autoReconnectNow(): Boolean = prefs.getBoolean(Keys.AUTO_RECONNECT, true)

    fun autoConnectNow(): Boolean = prefs.getBoolean(Keys.AUTO_CONNECT, false)

    fun killSwitchNow(): Boolean = prefs.getBoolean(Keys.KILL_SWITCH, false)

    fun notificationsNow(): Boolean = prefs.getBoolean(Keys.NOTIFICATIONS, true)

    fun setTheme(value: String) = put { edit -> edit.putString(Keys.THEME, value) }

    fun setAutoConnect(value: Boolean) = put { edit -> edit.putBoolean(Keys.AUTO_CONNECT, value) }

    fun setAutoReconnect(value: Boolean) = put { edit -> edit.putBoolean(Keys.AUTO_RECONNECT, value) }

    fun setNotifications(value: Boolean) = put { edit -> edit.putBoolean(Keys.NOTIFICATIONS, value) }

    fun setNetworkSwitching(value: Boolean) =
        put { edit -> edit.putBoolean(Keys.NETWORK_SWITCHING, value) }

    fun setKillSwitch(value: Boolean) = put { edit -> edit.putBoolean(Keys.KILL_SWITCH, value) }

    fun setSelectedServer(id: String, displayName: String = "") = put { edit ->
        edit.putString(Keys.SERVER_ID, id)
        if (displayName.isNotEmpty()) edit.putString(Keys.LAST_SERVER_NAME, displayName)
    }

    /** True when the control plane has already accepted this install's device token. */
    fun isDeviceRegistered(deviceId: String): Boolean = prefs.getString(Keys.REGISTERED_DEVICE, null) == deviceId

    fun markDeviceRegistered(deviceId: String) = put { edit ->
        edit.putString(Keys.REGISTERED_DEVICE, deviceId)
    }

    fun clearDeviceRegistration() = put { edit -> edit.remove(Keys.REGISTERED_DEVICE) }

    /** Emits the current value, then a fresh value whenever this key is written. */
    private fun <T> pref(key: String, fallback: T): Flow<T> = callbackFlow {
        trySend(read(key, fallback))
        val listener = SharedPreferences.OnSharedPreferenceChangeListener { _, changed ->
            if (changed == key) trySend(read(key, fallback))
        }
        prefs.registerOnSharedPreferenceChangeListener(listener)
        awaitClose { prefs.unregisterOnSharedPreferenceChangeListener(listener) }
    }.distinctUntilChanged()

    @Suppress("UNCHECKED_CAST")
    private fun <T> read(key: String, fallback: T): T = when (fallback) {
        is String -> (prefs.getString(key, fallback) ?: fallback) as T
        is Boolean -> prefs.getBoolean(key, fallback) as T
        is Int -> prefs.getInt(key, fallback) as T
        else -> fallback
    }

    private fun put(block: (SharedPreferences.Editor) -> Unit) {
        val edit = prefs.edit()
        block(edit)
        edit.apply()
    }

    companion object {
        const val AUTO = "auto"
        private const val FILE = "ajboi_settings"
    }
}
