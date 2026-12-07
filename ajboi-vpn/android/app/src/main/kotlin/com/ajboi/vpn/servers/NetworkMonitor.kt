package com.ajboi.vpn.servers

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow

data class UnderlyingNetwork(val available: Boolean, val wifi: Boolean, val cellular: Boolean, val metered: Boolean)

/**
 * Observes the physical network under the tunnel so the app can rebind the WireGuard socket
 * after a Wi-Fi <-> mobile handover instead of leaving a dead tunnel behind.
 */
class NetworkMonitor(private val context: Context) {

    fun changes(): Flow<UnderlyingNetwork> = callbackFlow {
        val cm = context.getSystemService(ConnectivityManager::class.java)
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) { trySend(current(cm)) }
            override fun onLost(network: Network) { trySend(current(cm)) }
            override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) { trySend(current(cm)) }
        }
        val request = NetworkRequest.Builder()
            .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .removeCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN)
            .build()
        runCatching { cm.registerNetworkCallback(request, callback) }
        trySend(current(cm))
        awaitClose { runCatching { cm.unregisterNetworkCallback(callback) } }
    }

    fun current(cm: ConnectivityManager = context.getSystemService(ConnectivityManager::class.java)): UnderlyingNetwork {
        val active = cm.activeNetwork
        val caps = active?.let { cm.getNetworkCapabilities(it) }
        val wifi = caps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
        val cellular = caps?.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) == true
        val metered = caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED) != true
        return UnderlyingNetwork(
            available = caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true,
            wifi = wifi,
            cellular = cellular,
            metered = metered,
        )
    }
}
