package com.ajboi.vpn.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.ajboi.vpn.ui.theme.TextSecondary

@Composable
fun LegalScreen(title: String, body: String, onBack: () -> Unit) {
    Column(
        Modifier
            .fillMaxSize()
            .padding(horizontal = 20.dp)
            .verticalScroll(rememberScrollState()),
    ) {
        Text(
            "‹ Back",
            style = MaterialTheme.typography.labelLarge,
            color = MaterialTheme.colorScheme.primary,
            modifier = Modifier.clickable(onClick = onBack).padding(vertical = 8.dp),
        )
        Text(title, style = MaterialTheme.typography.headlineMedium)
        Spacer(Modifier.height(12.dp))
        Text(body, style = MaterialTheme.typography.bodyMedium, color = TextSecondary)
        Spacer(Modifier.height(32.dp))
    }
}

/**
 * Copy of docs/PRIVACY_POLICY.md and docs/THIRD_PARTY_LICENSES.md shipped in-app so users can
 * read them offline. Keep in sync with the files in ajboi-vpn/docs.
 */
object Docs {
    val PRIVACY = """
        AJBOI VPN — Privacy Policy
        Effective: 2026-12-07

        1. What we collect
        AJBOI VPN has no accounts. On first connect the app generates a random device identifier
        and a random bearer secret, stored encrypted on your device with the Android Keystore.
        The control plane stores: that identifier, the WireGuard public key of your peer,
        the IP address assigned inside the VPN subnet, timestamps for the peer's lease, and
        byte counters used for capacity management. Nothing else.

        2. What we do not collect
        No browsing history. No DNS query logs. No packet contents. No app usage. No location.
        No advertising identifier. No contacts, photos or files. There is no analytics or crash
        reporting SDK in the app.

        3. What the exit server can see
        Because traffic leaves the internet from the exit node, that server can observe the
        destination IP and port of your connections, plus the volume and timing of your traffic.
        AJBOI does not log these destinations. Like any VPN operator we cannot promise
        cryptographic anonymity: an observer who correlates your traffic before and after the
        tunnel, or an account you are logged into in a browser, can still identify you.

        4. Key handling
        Your WireGuard private key is generated on the device and never leaves it. The server
        only ever holds your public key. Private server keys stay on the server and are never
        exposed through any API.

        5. Retention
        Peer leases expire automatically and are removed. Aggregate counters are retained for
        capacity planning only, are not linked to destinations, and are deleted with the device
        record when a peer is released.

        6. Your choices
        Disconnect at any time; the app releases the peer immediately. Clearing app data
        destroys the device identity and encrypted profile. There is no account to delete.

        7. Contact
        support@ajboi.vpn
    """.trimIndent()

    val LICENSES = """
        AJBOI VPN is built on open-source software. Principal components:

        • WireGuard for Android (com.wireguard.android:tunnel, wg-go, wg-tools)
          Copyright © WireGuard LLC. Licensed under the Apache License 2.0.
          https://git.zx2c4.com/wireguard-android

        • AndroidX / Jetpack Compose / Material 3
          Copyright © The Android Open Source Project. Apache License 2.0.

        • Kotlin, kotlinx.coroutines, kotlinx.serialization
          Copyright © JetBrains s.r.o. Apache License 2.0.

        • BoringTun (WireGuard userspace implementation used by the server side)
          Copyright © Cloudflare, Inc. Licensed under the BSD 3-Clause License.

        Full license texts are distributed in the repository under
        ajboi-vpn/docs/THIRD_PARTY_LICENSES.md and in the APK's assets.
    """.trimIndent()
}
