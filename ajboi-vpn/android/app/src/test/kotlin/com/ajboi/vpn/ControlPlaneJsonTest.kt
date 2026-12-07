package com.ajboi.vpn

import com.ajboi.vpn.data.WireGuardProfile
import com.ajboi.vpn.net.Json
import com.ajboi.vpn.net.parseDirectory
import com.ajboi.vpn.net.parsePeerConfig
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The control-plane wire format.
 *
 * This parser is the only thing between a compromised or buggy API and the tunnel config, so
 * the tests here are deliberately adversarial: truncated bodies, wrong types, missing fields,
 * deeply nested payloads and trailing garbage must all be rejected rather than half-parsed.
 */
class ControlPlaneJsonTest {

    private val directory = """
        {"generatedAt":"2026-01-02T03:04:05Z","servers":[
          {"id":"lag-1","name":"Lagos 1","country":"Nigeria","countryCode":"NG","city":"Lagos",
           "hostname":"ng1.example.net","port":51820,"publicKey":"xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=",
           "subnet":"10.66.1.0/24","status":"online","loadPercent":32,"capacity":200,"peersActive":64,
           "ipv6Enabled":true,"dns":["10.66.1.1"],"mtu":1380,"lastHealthAt":"2026-01-02T03:04:00Z"},
          {"id":"","name":"dropped because the id is blank","hostname":"x","publicKey":"y"}
        ]}
    """.trimIndent()

    @Test
    fun `parses a directory and drops malformed entries`() {
        val parsed = parseDirectory(Json.parse(directory))
        assertEquals(1, parsed.servers.size)
        val server = parsed.servers.single()
        assertEquals("lag-1", server.id)
        assertEquals(51820, server.port)
        assertEquals(32, server.loadPercent)
        assertEquals(listOf("10.66.1.1"), server.dnsServers)
        assertTrue(server.ipv6Enabled)
    }

    @Test
    fun `an empty directory is empty, not an error`() {
        assertEquals(0, parseDirectory(Json.parse("""{"servers":[]}""")).servers.size)
        assertEquals(0, parseDirectory(Json.parse("""{}""")).servers.size)
    }

    @Test
    fun `peer config is parsed with v6 and psk`() {
        val body = """
            {"configId":"cfg_1","serverId":"lag-1","interfaceAddress":"10.66.1.2/32",
             "interfaceAddressV6":"fd00:0a42:0001::2/128",
             "privateKey":"","peerPublicKey":"xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=",
             "presharedKey":"yAnz5TF+lXXJte14tji3zlMNq+hd2rYUIgJBgB3fBmk=",
             "endpoint":"ng1.example.net:51820","allowedIps":["0.0.0.0/0","::/0"],
             "dns":["10.66.1.1"],"mtu":1380,"persistentKeepalive":25,
             "issuedAt":1760000000,"expiresAt":1760043200}
        """.trimIndent()
        val peer = parsePeerConfig(Json.parse(body))
        assertEquals("fd00:0a42:0001::2/128", peer.interfaceAddressV6)
        assertEquals(listOf("0.0.0.0/0", "::/0"), peer.allowedIps)
        assertEquals(25, peer.persistentKeepalive)
        assertEquals(1760043200L, peer.expiresAt)
        // The server must never hand us a private key: an empty field is the contract.
        assertEquals("", peer.privateKey)
    }

    @Test(expected = com.ajboi.vpn.net.ApiException::class)
    fun `peer config without an endpoint fails closed`() {
        parsePeerConfig(Json.parse("""{"serverId":"lag-1","interfaceAddress":"10.66.1.2/32","peerPublicKey":"k="}"""))
    }

    @Test
    fun `missing fields read as null instead of throwing`() {
        val root = Json.parse("""{"a":1}""")
        assertNull(root.string("b"))
        assertNull(root.int("b"))
        assertNull(root.bool("a"))
        assertNull(root.array("a"))
    }

    @Test
    fun `wrong types are not coerced across kinds`() {
        val root = Json.parse("""{"n":"12","s":12,"b":"true"}""")
        assertNull(root.int("n"))
        assertNull(root.string("s"))
        assertNull(root.bool("b"))
    }

    @Test
    fun `rejects truncated input`() {
        for (broken in listOf("""{"a":""", """{"a":1""", """[""", "\"unterminated", "{'a':1}")) {
            val rejected = runCatching { Json.parse(broken) }.isFailure
            assertTrue("expected rejection of $broken", rejected)
        }
    }

    @Test
    fun `rejects trailing garbage`() {
        assertTrue(runCatching { Json.parse("""{"a":1} trailing""") }.isFailure)
    }

    @Test
    fun `rejects absurd nesting`() {
        val deep = "[".repeat(200) + "]".repeat(200)
        assertTrue(runCatching { Json.parse(deep) }.isFailure)
    }

    @Test
    fun `rejects oversized payloads`() {
        val huge = "\"" + "a".repeat(1 shl 20) + "\""
        assertTrue(runCatching { Json.parse(huge) }.isFailure)
    }

    @Test
    fun `escapes round-trip through the parser`() {
        val root = Json.parse(Json.obj("message" to "quote\" backslash\\ newline\n tab\t unicode\u00e9"))
        assertEquals("quote\" backslash\\ newline\n tab\t unicode\u00e9", root.string("message"))
    }

    @Test
    fun `escaped surrogate pairs decode to the original characters`() {
        val root = Json.parse("""{"s":"\u0041\u00e9"}""")
        assertEquals("A\u00e9", root.string("s"))
    }

    @Test
    fun `serialises only the fields it was given`() {
        assertEquals("""{"a":1}""", Json.obj("a" to 1, "b" to null))
        assertEquals("""{"s":"x","n":7}""", Json.obj("s" to "x", "n" to 7))
    }
}

/**
 * The at-rest profile format. It is written by the app, read back by the VPN service, and the
 * private key travels through it, so a round-trip bug is a connection bug and a leak risk.
 */
class ProfileCodecTest {

    private val profile = WireGuardProfile(
        serverId = "lag-1",
        interfaceAddress = "10.66.1.2/32",
        interfaceAddressV6 = "fd00:0a42:0001::2/128",
        privateKeyBase64 = "yAnz5TF+lXXJte14tji3zlMNq+hd2rYUIgJBgB3fBmk=",
        peerPublicKeyBase64 = "xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=",
        presharedKeyBase64 = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
        endpoint = "ng1.example.net:51820",
        allowedIps = listOf("0.0.0.0/0", "::/0"),
        dnsServers = listOf("10.66.1.1"),
        mtu = 1380,
        persistentKeepalive = 25,
        issuedAtEpochSeconds = 1760000000,
        expiresAtEpochSeconds = 1760043200,
    )

    @Test
    fun `round-trips every field`() {
        val restored = WireGuardProfile.decode(profile.encode())
        assertEquals(profile.serverId, restored.serverId)
        assertEquals(profile.interfaceAddress, restored.interfaceAddress)
        assertEquals(profile.interfaceAddressV6, restored.interfaceAddressV6)
        assertEquals(profile.privateKeyBase64, restored.privateKeyBase64)
        assertEquals(profile.peerPublicKeyBase64, restored.peerPublicKeyBase64)
        assertEquals(profile.presharedKeyBase64, restored.presharedKeyBase64)
        assertEquals(profile.endpoint, restored.endpoint)
        assertEquals(profile.allowedIps, restored.allowedIps)
        assertEquals(profile.dnsServers, restored.dnsServers)
        assertEquals(profile.mtu, restored.mtu)
        assertEquals(profile.persistentKeepalive, restored.persistentKeepalive)
        assertEquals(profile.issuedAtEpochSeconds, restored.issuedAtEpochSeconds)
        assertEquals(profile.expiresAtEpochSeconds, restored.expiresAtEpochSeconds)
        assertEquals(profile.toWgQuickConfig(), restored.toWgQuickConfig())
    }

    @Test
    fun `optional fields stay optional`() {
        val minimal = profile.copy(interfaceAddressV6 = null, presharedKeyBase64 = null, persistentKeepalive = null)
        val restored = WireGuardProfile.decode(minimal.encode())
        assertNull(restored.interfaceAddressV6)
        assertNull(restored.presharedKeyBase64)
        assertNull(restored.persistentKeepalive)
    }

    @Test
    fun `unknown keys from a newer writer are ignored, not fatal`() {
        val future = profile.encode() + "footerAddedLater=1\n"
        assertEquals("lag-1", WireGuardProfile.decode(future).serverId)
    }

    @Test
    fun `missing required fields fail closed`() {
        for (key in listOf("serverId", "interfaceAddress", "privateKey", "peerPublicKey", "endpoint")) {
            val damaged = profile.encode().lineSequence()
                .filterNot { it.startsWith("$key=") }
                .joinToString("\n")
            assertTrue("expected rejection when $key is missing", runCatching { WireGuardProfile.decode(damaged) }.isFailure)
        }
    }

    @Test
    fun `dual stack is only claimed when the tunnel really carries the v6 default route`() {
        val v4Only = profile.copy(interfaceAddressV6 = null, allowedIps = listOf("0.0.0.0/0"))
        assertFalse(com.ajboi.vpn.vpn.VpnState.ipv6CarriedInTunnel(v4Only))

        // A v6 address without ::/0 still does not route v6 traffic: not leak safe.
        val halfRouted = profile.copy(allowedIps = listOf("0.0.0.0/0"))
        assertFalse(com.ajboi.vpn.vpn.VpnState.ipv6CarriedInTunnel(halfRouted))

        // Routing ::/0 without owning a v6 address is equally dishonest.
        val noAddress = profile.copy(interfaceAddressV6 = null, allowedIps = listOf("0.0.0.0/0", "::/0"))
        assertFalse(com.ajboi.vpn.vpn.VpnState.ipv6CarriedInTunnel(noAddress))

        assertTrue(com.ajboi.vpn.vpn.VpnState.ipv6CarriedInTunnel(profile))
    }

    @Test
    fun `an unknown format version fails closed`() {
        val bumped = profile.encode().replaceFirst("v=1", "v=2")
        assertTrue(runCatching { WireGuardProfile.decode(bumped) }.isFailure)
    }
}
