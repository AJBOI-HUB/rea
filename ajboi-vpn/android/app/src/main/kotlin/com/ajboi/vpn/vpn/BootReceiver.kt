package com.ajboi.vpn.vpn

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.VpnService
import com.ajboi.vpn.AjboiVpnApp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

/**
 * Auto-connect on boot / app update.
 *
 * Android does not let an app start a VPN from BOOT_COMPLETED without prior user consent.
 * We therefore only act when (a) the user enabled auto-connect, and (b) VPN consent is
 * already recorded by the system ([VpnService.prepare] returns null). Otherwise the app
 * simply opens normally on next launch — no fake "always on" promise.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        if (action != Intent.ACTION_BOOT_COMPLETED && action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        val app = context.applicationContext as? AjboiVpnApp ?: return
        val pending = goAsync()
        val scope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
        scope.launch {
            try {
                val autoConnect = app.container.settings.autoConnect().first()
                val consentGiven = VpnService.prepare(context) == null
                if (autoConnect && consentGiven) {
                    AjboiVpnService.start(context)
                }
            } finally {
                pending.finish()
            }
        }
    }
}
