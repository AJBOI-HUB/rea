package com.ajboi.vpn.data

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

private val Context.dataStore: DataStore<Preferences> by preferencesDataStore(name = "ajboi_settings")

/**
 * Non-sensitive user preferences. Nothing here identifies a person or records activity.
 * There is intentionally no browsing history, no per-connection log and no device fingerprint.
 */
class SettingsStore(private val context: Context) {

    private object Keys {
        val THEME = stringPreferencesKey("theme")                 // dark | light | system
        val AUTO_CONNECT = booleanPreferencesKey("auto_connect")
        val AUTO_RECONNECT = booleanPreferencesKey("auto_reconnect")
        val NOTIFICATIONS = booleanPreferencesKey("notifications")
        val NETWORK_SWITCHING = booleanPreferencesKey("network_switching")
        val KILL_SWITCH = booleanPreferencesKey("kill_switch")
        val SERVER_ID = stringPreferencesKey("server_id")          // "auto" or a server id
        val LAST_SERVER_NAME = stringPreferencesKey("last_server_name")
        val REGISTERED_DEVICE = stringPreferencesKey("registered_device")
    }

    val theme: Flow<String> = context.dataStore.data.map { it[Keys.THEME] ?: "dark" }
    val autoConnect: Flow<Boolean> = context.dataStore.data.map { it[Keys.AUTO_CONNECT] ?: false }
    val autoReconnect: Flow<Boolean> = context.dataStore.data.map { it[Keys.AUTO_RECONNECT] ?: true }
    val notifications: Flow<Boolean> = context.dataStore.data.map { it[Keys.NOTIFICATIONS] ?: true }
    val networkSwitching: Flow<Boolean> = context.dataStore.data.map { it[Keys.NETWORK_SWITCHING] ?: true }
    val killSwitch: Flow<Boolean> = context.dataStore.data.map { it[Keys.KILL_SWITCH] ?: false }
    val selectedServerId: Flow<String> = context.dataStore.data.map { it[Keys.SERVER_ID] ?: AUTO }
    val lastServerName: Flow<String> = context.dataStore.data.map { it[Keys.LAST_SERVER_NAME] ?: "" }

    suspend fun setTheme(value: String) = edit { it[Keys.THEME] = value }
    suspend fun setAutoConnect(value: Boolean) = edit { it[Keys.AUTO_CONNECT] = value }
    suspend fun setAutoReconnect(value: Boolean) = edit { it[Keys.AUTO_RECONNECT] = value }
    suspend fun setNotifications(value: Boolean) = edit { it[Keys.NOTIFICATIONS] = value }
    suspend fun setNetworkSwitching(value: Boolean) = edit { it[Keys.NETWORK_SWITCHING] = value }
    suspend fun setKillSwitch(value: Boolean) = edit { it[Keys.KILL_SWITCH] = value }
    suspend fun setSelectedServer(id: String, displayName: String = "") = edit {
        it[Keys.SERVER_ID] = id
        if (displayName.isNotEmpty()) it[Keys.LAST_SERVER_NAME] = displayName
    }

    /** True when the control plane has already accepted this install's device token. */
    suspend fun isDeviceRegistered(deviceId: String): Boolean =
        context.dataStore.data.first()[Keys.REGISTERED_DEVICE] == deviceId

    suspend fun markDeviceRegistered(deviceId: String) = edit { it[Keys.REGISTERED_DEVICE] = deviceId }

    suspend fun clearDeviceRegistration() = edit { it.remove(Keys.REGISTERED_DEVICE) }

    private suspend fun edit(block: (androidx.datastore.preferences.core.MutablePreferences) -> Unit) {
        context.dataStore.edit { block(it) }
    }

    companion object {
        const val AUTO = "auto"
    }
}
