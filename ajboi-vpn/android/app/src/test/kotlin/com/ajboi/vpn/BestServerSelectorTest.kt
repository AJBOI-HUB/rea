package com.ajboi.vpn

import com.ajboi.vpn.net.ServerDto
import com.ajboi.vpn.servers.ServerHealth
import com.ajboi.vpn.servers.ServerSelection
import com.ajboi.vpn.servers.ServerUi
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BestServerSelectorTest {

    @Test
    fun `prefers low latency over reported load`() {
        val slow = ServerUi(dto("slow", load = 5), ServerHealth(190, true, probedAt = 1_700_000_000_000))
        val fast = ServerUi(dto("fast", load = 25), ServerHealth(40, true, probedAt = 1_700_000_000_000))
        assertEquals("fast", ServerSelection.best(listOf(slow, fast))?.dto?.id)
    }

    @Test
    fun `never selects maintenance or offline servers`() {
        val maintenance = ServerUi(dto("m", 0, "maintenance"), ServerHealth(1, true, probedAt = 1_700_000_000_000))
        val offline = ServerUi(dto("o", 0, "offline"), ServerHealth(1, true, probedAt = 1_700_000_000_000))
        val online = ServerUi(dto("on", 40, "online"), ServerHealth(120, true, probedAt = 1_700_000_000_000))
        assertEquals("on", ServerSelection.best(listOf(maintenance, offline, online))?.dto?.id)
    }

    @Test
    fun `skips servers at capacity`() {
        val full = ServerUi(dto("full", 10, capacity = 50, peersActive = 50), ServerHealth(10, true, probedAt = 1_700_000_000_000))
        val free = ServerUi(dto("free", 60, capacity = 50, peersActive = 12), ServerHealth(200, true, probedAt = 1_700_000_000_000))
        assertEquals("free", ServerSelection.best(listOf(full, free))?.dto?.id)
    }

    @Test
    fun `deprioritises probed-but-unreachable servers`() {
        val unreachable = ServerUi(dto("dead", 0), ServerHealth(null, false, probedAt = 1_700_000_000_000))
        val reachable = ServerUi(dto("live", 50), ServerHealth(150, true, probedAt = 1_700_000_000_000))
        assertEquals("live", ServerSelection.best(listOf(unreachable, reachable))?.dto?.id)
    }

    @Test
    fun `an unprobed server is treated as neutral, not as dead`() {
        val unprobed = ServerUi(dto("new", 0), ServerHealth(null, false, probedAt = 0))
        val sluggish = ServerUi(dto("slow", 40), ServerHealth(600, true, probedAt = 1_700_000_000_000))
        assertEquals("new", ServerSelection.best(listOf(unprobed, sluggish))?.dto?.id)
    }

    @Test
    fun `returns null when nothing is selectable`() {
        assertNull(ServerSelection.best(listOf(ServerUi(dto("x", 0, "offline")))))
        assertNull(ServerSelection.best(emptyList()))
    }

    private fun dto(id: String, load: Int, status: String = "online", capacity: Int = 100, peersActive: Int = 1) =
        ServerDto(
            id = id,
            name = "Test $id",
            country = "Nigeria",
            countryCode = "NG",
            city = "Lagos",
            hostname = "vpn-$id.example.net",
            port = 51820,
            publicKey = "xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=",
            subnet = "10.66.0.0/24",
            status = status,
            loadPercent = load,
            capacity = capacity,
            peersActive = peersActive,
        )
}
