package com.ajboi.vpn

import com.ajboi.vpn.net.AjboiApi
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The control-plane URL policy.
 *
 * Release builds must talk TLS and nothing else. The only tolerated exception is a developer's
 * own machine in a debug build; that privilege must not leak into a release configuration or
 * extend to arbitrary hosts, so both halves are asserted here.
 */
class ApiBaseUrlTest {

    private val release = AjboiApi("https://api.ajboi.example/")
    private val debug = AjboiApi("https://api.ajboi.example/", allowPrivateCleartext = true)

    @Test
    fun `https is always accepted`() {
        assertTrue(release.isAllowedBaseUrl("https://api.ajboi.example/"))
        assertTrue(release.isAllowedBaseUrl("https://control-plane.internal:8443/v1"))
        assertTrue(debug.isAllowedBaseUrl("https://api.ajboi.example/"))
    }

    @Test
    fun `release rejects every cleartext host, including loopback`() {
        for (url in listOf(
            "http://10.0.2.2:8080/",
            "http://localhost:8080/",
            "http://127.0.0.1:8080/",
            "http://api.ajboi.example/",
        )) {
            assertFalse("release must reject $url", release.isAllowedBaseUrl(url))
        }
    }

    @Test
    fun `debug allows only loopback and the emulator host`() {
        assertTrue(debug.isAllowedBaseUrl("http://10.0.2.2:8080/"))
        assertTrue(debug.isAllowedBaseUrl("http://localhost:8080/"))
        assertTrue(debug.isAllowedBaseUrl("http://127.0.0.1:8080/"))

        // A LAN address, a lookalike name and a public host are all still refused.
        assertFalse(debug.isAllowedBaseUrl("http://192.168.1.50:8080/"))
        assertFalse(debug.isAllowedBaseUrl("http://10.0.2.2.evil.example/"))
        assertFalse(debug.isAllowedBaseUrl("http://api.ajboi.example/"))
        assertFalse(debug.isAllowedBaseUrl("ftp://localhost/"))
        assertFalse(debug.isAllowedBaseUrl("http://notlocalhost:8080/"))
    }

    @Test
    fun `trailing paths and ports cannot smuggle a different host`() {
        assertFalse(debug.isAllowedBaseUrl("http://localhost.evil.example:8080/"))
        assertFalse(debug.isAllowedBaseUrl("http://evil.example/localhost"))
    }
}
