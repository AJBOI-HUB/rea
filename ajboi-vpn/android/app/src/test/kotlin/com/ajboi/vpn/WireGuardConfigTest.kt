package com.ajboi.vpn

import com.ajboi.vpn.data.WireGuardProfile
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The wg-quick text produced here is what actually reaches the WireGuard userspace backend,
 * so it is asserted precisely. A malformed AllowedIPs or a missing DNS line is a real leak.
 */
class WireGuardProfileTest {

    private val profile = WireGuardProfile(
        serverId = "lag-1",
        interfaceAddress = "10.66.0.2/32",
        interfaceAddressV6 = "fd00:66:66::2/128",
        privateKeyBase64 = "yAnz5TF+lXXJte14tji3zlMNq+hd2rYUIgJBgB3fBmk=",
        peerPublicKeyBase64 = "xTIBA5rboUvnH4htodjb6e697QjLERt1NAB4mZqp8Dg=",
        presharedKeyBase64 = "FpCyhws9cxwWoV4xELtfJvjJN+zQVRPISllRWgeopVE=",
        endpoint = "vpn.example.net:51820",
        allowedIps = listOf("0.0.0.0/0", "::/0"),
        dnsServers = listOf("10.66.0.1"),
        mtu = 1380,
        persistentKeepalive = 25,
        issuedAtEpochSeconds = 100,
        expiresAtEpochSeconds = 200,
    )

    @Test
    fun `renders interface section with key, addresses and dns`() {
        val text = profile.toWgQuickConfig()
        assertTrue(text.startsWith("[Interface]"))
        assertTrue(text.contains("PrivateKey = yAnz5TF+lXXJte14tji3zlMNq+hd2rYUIgJBgB3fBmk="))
        assertTrue(text.contains("Address = 10.66.0.2/32"))
        assertTrue(text.contains("Address = fd00:66:66::2/128"))
        assertTrue(text.contains("DNS = 10.66.0.1"))
        assertTrue(text.contains("MTU = 1380"))
    }

    @Test
    fun `peer captures both families so ipv6 cannot leak`() {
        val text = profile.toWgQuickConfig()
        assertTrue(text.contains("AllowedIPs = 0.0.0.0/0, ::/0"))
        assertTrue(text.contains("Endpoint = vpn.example.net:51820"))
        assertTrue(text.contains("PresharedKey = FpCyhws9cxwWoV4xELtfJvjJN+zQVRPISllRWgeopVE="))
        assertTrue(text.contains("PersistentKeepalive = 25"))
    }

    @Test
    fun `toString never exposes the private key`() {
        assertFalse(profile.toString().contains(profile.privateKeyBase64))
        assertFalse(profile.toString().contains("PresharedKey"))
    }

    @Test
    fun `expiry is evaluated against supplied clock`() {
        assertFalse(profile.isExpired(nowEpochSeconds = 150))
        assertTrue(profile.isExpired(nowEpochSeconds = 200))
        assertTrue(profile.isExpired(nowEpochSeconds = 500))
    }

    @Test
    fun `profile without expiry never expires`() {
        assertFalse(profile.copy(expiresAtEpochSeconds = 0).isExpired(nowEpochSeconds = 10_000_000))
    }

    @Test
    fun `ipv6 and psk are optional`() {
        val minimal = profile.copy(interfaceAddressV6 = null, presharedKeyBase64 = null, persistentKeepalive = null)
        val text = minimal.toWgQuickConfig()
        assertFalse(text.contains("fd00:66:66::2"))
        assertFalse(text.contains("PresharedKey"))
        assertFalse(text.contains("PersistentKeepalive"))
        assertTrue(text.contains("AllowedIPs = 0.0.0.0/0, ::/0"))
    }
}
