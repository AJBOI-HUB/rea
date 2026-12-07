package com.ajboi.vpn.ui

import android.app.Application
import android.net.VpnService
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.ajboi.vpn.AjboiVpnApp
import com.ajboi.vpn.data.SettingsStore
import com.ajboi.vpn.servers.ServerUi
import com.ajboi.vpn.vpn.AjboiVpnService
import com.ajboi.vpn.vpn.VpnMetrics
import com.ajboi.vpn.vpn.VpnState
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class SettingsUiState(
    val theme: String = "dark",
    val autoConnect: Boolean = false,
    val autoReconnect: Boolean = true,
    val notifications: Boolean = true,
    val networkSwitching: Boolean = true,
    val killSwitch: Boolean = false,
    val selectedServerId: String = SettingsStore.AUTO,
    val lastServerName: String = "",
)

class VpnViewModel(app: Application) : AndroidViewModel(app) {

    private val container = (app as AjboiVpnApp).container

    val state: StateFlow<VpnState> = AjboiVpnService.state
    val metrics: StateFlow<VpnMetrics> = AjboiVpnService.metrics
    val servers: StateFlow<List<ServerUi>> = container.directory.servers
    val directoryError: StateFlow<String?> = container.directory.lastError
    val lastRefresh: StateFlow<Long> = container.directory.lastRefresh

    /** Theme only, collected by the Activity so the theme can switch without recomposing the world. */
    val theme: StateFlow<String> = container.settings.theme()
        .stateIn(viewModelScope, SharingStarted.Eagerly, "dark")

    val settings: StateFlow<SettingsUiState> = combine(
        combine(
            container.settings.theme(),
            container.settings.autoConnect(),
            container.settings.autoReconnect(),
            container.settings.notifications(),
            container.settings.networkSwitching(),
        ) { theme, autoConnect, autoReconnect, notifications, switching ->
            SettingsUiState(
                theme = theme,
                autoConnect = autoConnect,
                autoReconnect = autoReconnect,
                notifications = notifications,
                networkSwitching = switching,
            )
        },
        container.settings.killSwitch(),
        container.settings.selectedServerId(),
        container.settings.lastServerName(),
    ) { base, killSwitch, serverId, lastName ->
        base.copy(killSwitch = killSwitch, selectedServerId = serverId, lastServerName = lastName)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), SettingsUiState())

    private val _refreshing = MutableStateFlow(false)
    val refreshing: StateFlow<Boolean> = _refreshing.asStateFlow()

    private val _vpnPermissionNeeded = MutableStateFlow(false)
    val vpnPermissionNeeded: StateFlow<Boolean> = _vpnPermissionNeeded.asStateFlow()

    fun refreshServers() {
        if (_refreshing.value) return
        viewModelScope.launch {
            _refreshing.value = true
            container.directory.refresh(probe = true)
            _refreshing.value = false
        }
    }

    fun selectServer(server: ServerUi) {
        viewModelScope.launch {
            container.settings.setSelectedServer(server.dto.id, server.zone)
            val current = state.value
            if (current is VpnState.Connected) AjboiVpnService.reconnect(getApplication())
        }
    }

    fun selectAutomatic() {
        viewModelScope.launch {
            container.settings.setSelectedServer(SettingsStore.AUTO, getStringAuto())
            val current = state.value
            if (current is VpnState.Connected) AjboiVpnService.reconnect(getApplication())
        }
    }

    fun requestConnect() {
        val app = getApplication<Application>()
        if (VpnService.prepare(app) != null) {
            _vpnPermissionNeeded.value = true
            return
        }
        _vpnPermissionNeeded.value = false
        AjboiVpnService.start(app)
    }

    /**
     * Called by the Activity after the system VPN consent dialog returns.
     *
     * A refusal is *not* turned back into a pending request: doing so would re-open the
     * system dialog in a loop. We simply stay disconnected; the next Connect tap asks again.
     */
    fun onVpnPermissionResult(granted: Boolean) {
        _vpnPermissionNeeded.value = false
        if (granted) requestConnect()
    }

    fun disconnect() = AjboiVpnService.stop(getApplication())

    fun reconnect() = AjboiVpnService.reconnect(getApplication())

    fun clearPermissionRequest() { _vpnPermissionNeeded.value = false }

    fun setTheme(value: String) = launchSetting { container.settings.setTheme(value) }
    fun setAutoConnect(value: Boolean) = launchSetting { container.settings.setAutoConnect(value) }
    fun setAutoReconnect(value: Boolean) = launchSetting { container.settings.setAutoReconnect(value) }
    fun setNotifications(value: Boolean) = launchSetting { container.settings.setNotifications(value) }
    fun setNetworkSwitching(value: Boolean) = launchSetting { container.settings.setNetworkSwitching(value) }
    fun setKillSwitch(value: Boolean) = launchSetting { container.settings.setKillSwitch(value) }

    private fun launchSetting(block: suspend () -> Unit) {
        viewModelScope.launch { block() }
    }

    private fun getStringAuto() = "Automatic (fastest)"
}
