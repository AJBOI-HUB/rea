package com.ajboi.vpn.servers

import com.ajboi.vpn.data.SettingsStore
import com.ajboi.vpn.net.AjboiApi
import com.ajboi.vpn.net.ServerDto
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withContext
import java.io.File
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket

data class ServerHealth(
    val latencyMs: Int? = null,
    val reachable: Boolean = false,
    val probedAt: Long = 0,
)

data class ServerUi(
    val dto: ServerDto,
    val health: ServerHealth = ServerHealth(),
) {
    val zone: String get() = "${dto.city}, ${dto.country}"
    val displayName: String get() = dto.name
    val isSelectable: Boolean get() = dto.status == "online" || dto.status == "degraded"
    val statusLabel: String
        get() = when (dto.status) {
            "online" -> if (dto.loadPercent >= 80) "High load" else "Available"
            "degraded" -> "Degraded"
            "maintenance" -> "Maintenance"
            else -> "Offline"
        }
}

/**
 * Pure selection policy, kept separate from the coroutine/IO code so it is unit-testable.
 *
 * Ordering: selectable state first (online/degraded, below capacity), then a score that
 * blends measured latency with reported load. Unreachable servers carry a heavy penalty
 * rather than being excluded, so a stale probe cannot make the whole list unusable.
 */
object ServerSelection {
    private const val UNREACHABLE_PENALTY_MS = 9_000.0

    fun best(list: List<ServerUi>): ServerUi? {
        val candidates = list.filter {
            it.isSelectable && it.dto.peersActive < it.dto.capacity.coerceAtLeast(1)
        }
        return candidates.minByOrNull { score(it) }
    }

    /**
     * Latency is the dominant term.
     *  - never probed            -> neutral (before the first probe completes)
     *  - probed and reachable    -> measured milliseconds
     *  - probed and unreachable  -> heavy penalty, so a dead node loses to a live one
     */
    fun score(server: ServerUi): Double {
        val latency = server.health.latencyMs?.toDouble()
            ?: if (server.health.probedAt == 0L) 250.0 else UNREACHABLE_PENALTY_MS
        val loadPenalty = server.dto.loadPercent * 3.0
        val capacityPenalty = if (server.dto.capacity > 0) {
            200.0 * server.dto.peersActive / server.dto.capacity
        } else 0.0
        return latency + loadPenalty + capacityPenalty
    }
}

/**
 * Server catalogue + measurement.
 *
 * The directory is served by the AJBOI control plane over HTTPS. The app does NOT invent
 * servers: if the backend has no provisioned servers, the UI says so and connect stays
 * disabled. Latency is measured on-device by a TCP connect to the WireGuard UDP port host,
 * which is only an approximation of path latency (ICMP/UDP-specific probes are unavailable
 * to unprivileged apps) and is labelled as such in the UI.
 */
class ServerDirectory(
    private val api: AjboiApi,
    private val settings: SettingsStore,
    private val cacheFile: File? = null,
) {
    private val _servers = MutableStateFlow<List<ServerUi>>(emptyList())
    val servers: StateFlow<List<ServerUi>> = _servers.asStateFlow()

    private val _lastRefresh = MutableStateFlow(0L)
    val lastRefresh: StateFlow<Long> = _lastRefresh.asStateFlow()

    private val _lastError = MutableStateFlow<String?>(null)
    val lastError: StateFlow<String?> = _lastError.asStateFlow()

    suspend fun refresh(probe: Boolean = true): Result<List<ServerUi>> = withContext(Dispatchers.IO) {
        runCatching {
            val response = api.directory()
            val ui = response.servers
                .filter { it.hostname.isNotBlank() && it.publicKey.isNotBlank() }
                .map { ServerUi(it) }
            _servers.value = ui
            _lastRefresh.value = System.currentTimeMillis()
            _lastError.value = null
            if (probe && ui.isNotEmpty()) probeAll()
            _servers.value
        }.onFailure {
            _lastError.value = it.message ?: "directory unavailable"
        }
    }

    suspend fun probeAll(): List<ServerUi> = withContext(Dispatchers.IO) {
        val current = _servers.value
        if (current.isEmpty()) return@withContext current
        val probed = current.map { server ->
            async {
                val ms = tcpProbe(server.dto.hostname, server.dto.port)
                server.copy(
                    health = ServerHealth(
                        latencyMs = ms,
                        reachable = ms != null,
                        probedAt = System.currentTimeMillis(),
                    ),
                )
            }
        }.map { deferred -> deferred.await() }
        _servers.value = probed
        probed
    }

    /**
     * Best-server selection used by "Automatic".
     *
     * Score: reachability first, then a blend of latency and reported load. Servers in
     * maintenance/offline or at capacity are never chosen.
     */
    fun bestServer(list: List<ServerUi> = _servers.value): ServerUi? = ServerSelection.best(list)

    suspend fun resolveSelected(): ServerUi? {
        val id = settings.selectedServerId().first()
        val list = _servers.value
        if (id == SettingsStore.AUTO) return bestServer(list) ?: list.firstOrNull { it.isSelectable }
        return list.firstOrNull { it.dto.id == id && it.isSelectable }
    }

    private fun tcpProbe(host: String, port: Int, timeoutMs: Int = 2500): Int? {
        return try {
            val start = System.nanoTime()
            Socket().use { socket ->
                socket.connect(InetSocketAddress(InetAddress.getByName(host), port), timeoutMs)
            }
            ((System.nanoTime() - start) / 1_000_000).toInt()
        } catch (t: Throwable) {
            null
        }
    }
}
