package com.ajboi.vpn.contract

import com.ajboi.vpn.net.ApiException
import com.ajboi.vpn.net.Json
import com.ajboi.vpn.net.parseDirectory
import com.ajboi.vpn.net.parsePeerConfig
import com.ajboi.vpn.net.parseRegisterDevice
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Deserialises payloads captured from the running control plane.
 *
 * The fixtures in this directory are not hand-written. They are the raw response bytes from
 * `infra/test/contract-capture.mjs`, which boots the real Fastify API and the real exit-node
 * agent and walks the same sequence the app walks. Regenerate with:
 *
 *     node infra/test/contract-capture.mjs
 *
 * so a server-side field rename shows up as a failing test here instead of as a client that
 * silently sees an empty server list on a device.
 */
class ContractFixturesTest {

    /** Tests run with the module root as CWD (Gradle) — fall back to the source tree. */
    private fun fixture(name: String): String {
        val candidates = listOf(
            File("src/test/kotlin/com/ajboi/vpn/contract/$name"),
            File("android/app/src/test/kotlin/com/ajboi/vpn/contract/$name"),
        )
        val file = candidates.firstOrNull { it.isFile }
            ?: error("contract fixture $name not found; run node infra/test/contract-capture.mjs")
        return file.readText()
    }

    @Test
    fun `live directory parses with every field the UI needs`() {
        val directory = parseDirectory(Json.parse(fixture("directory.json")))
        assertTrue("directory should be non-empty", directory.servers.isNotEmpty())
        assertTrue(directory.generatedAt.isNotBlank())
        val server = directory.servers.first()
        assertEquals("srv_contract", server.id)
        assertEquals("Contract Test Exit", server.name)
        assertEquals("Nigeria", server.country)
        assertEquals("NG", server.countryCode)
        assertEquals("Lagos", server.city)
        assertEquals("contract-1.example.net", server.hostname)
        assertEquals(51820, server.port)
        assertEquals("13+VxOOzSjGzVlCbqZ66UlRVvQtT6+1SAjDrD0VARgU=", server.publicKey)
        assertEquals("online", server.status)
        assertEquals(100, server.capacity)
        assertTrue(server.ipv6Enabled)
        assertEquals(listOf("10.67.0.1"), server.dnsServers)
        assertEquals(1380, server.mtu)
        assertNotNull(server.lastHealthAt)
    }

    @Test
    fun `live peer response yields a usable profile`() {
        val peer = parsePeerConfig(Json.parse(fixture("peer.json")))
        assertEquals("srv_contract", peer.serverId)
        assertEquals("10.67.0.2/32", peer.interfaceAddress)
        assertEquals("fd00:0a43:0000::2/128", peer.interfaceAddressV6)
        assertEquals("", peer.privateKey)
        assertEquals("13+VxOOzSjGzVlCbqZ66UlRVvQtT6+1SAjDrD0VARgU=", peer.peerPublicKey)
        assertTrue(peer.presharedKey!!.endsWith("="))
        assertEquals("contract-1.example.net:51820", peer.endpoint)
        // Both families must be routed, or IPv6 traffic escapes the tunnel.
        assertEquals(listOf("0.0.0.0/0", "::/0"), peer.allowedIps)
        assertEquals(1380, peer.mtu)
        assertEquals(25, peer.persistentKeepalive)
        assertTrue(peer.expiresAt > peer.issuedAt)
        assertTrue(peer.configId.startsWith("cfg_"))
    }

    @Test
    fun `live registration echoes the token the device sent`() {
        val registration = parseRegisterDevice(Json.parse(fixture("register.json")))
        assertTrue(registration.deviceId.startsWith("dev_"))
        assertEquals("c".repeat(64), registration.deviceToken)
    }

    @Test
    fun `live error envelope carries a machine code and a human message`() {
        val root = Json.parse(fixture("error.json"))
        assertEquals("device_auth", root.string("error"))
        assertEquals("invalid device token", root.string("message"))
    }

    @Test
    fun `a non-2xx body still parses into an ApiException the UI can show`() {
        // Mirrors the code path in AjboiApi.request(): parse, then throw with both halves.
        val root = Json.parse(fixture("error.json"))
        val error = ApiException(
            statusCode = 401,
            code = root.string("error") ?: "http_401",
            message = root.string("message") ?: "Request failed with HTTP 401",
        )
        assertEquals("device_auth", error.code)
        assertTrue(error.message.isNotBlank())
    }
}
