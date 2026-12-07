# AJBOI VPN — Device Test Plan

Run these on a real Android device (API 26+ recommended, API 30+ for full kill-switch paths).
Each row must be recorded with an actual observation; do not mark a pass from expectation.

## 0. Build & install

```bash
cd android && ./gradlew :app:assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Record: APK size, `aapt dump badging` permissions, install result.

## 1. Consent

1. Launch app → tap **Connect**.
2. Expect the Android VPN consent sheet naming "AJBOI VPN".
3. Tap **OK** → status must move to _Negotiating WireGuard handshake…_ then _Connected_.
4. Tap Connect and **Cancel** the sheet → status must return to _Connection failed_ with the
   permission message. It must never show Connected.

## 2. Handshake & exit IP

1. Before connecting, note the **Original IP** after connecting.
2. Connect. **Public IP** must differ and must not be your ISP address.
3. Verify independently:
   ```bash
   adb shell am start -a android.intent.action.VIEW -d https://ifconfig.co
   ```
   The page must show the exit node's IP.

## 3. Traffic

```bash
adb shell ping -c 3 1.1.1.1
adb shell dumpsys netstats | grep -i vpn   # bytes must increase
```

Dashboard **Active peers** for that server must be ≥ 1.

## 4. DNS

```bash
adb shell nslookup example.com 10.66.0.1   # in-tunnel resolver answers
```

Diagnostics → "DNS resolution" green. Visit `dnsleaktest.com` extended test: resolver must be
the exit node's, with no ISP resolver listed.

## 5. IPv6 leak

1. Connect. Open `test-ipv6.com`.
2. Either IPv6 is unreachable (blocked) **or** it reports the exit node's address.
   Your native IPv6 address appearing = **leak → fail**.

## 6. Disconnect

1. Tap stop. Status → _Not connected_; notification disappears.
2. Dashboard: peer gone from the server.
3. `curl ifconfig.co` from the phone returns the original IP.

## 7. Network handover

1. Connect on Wi-Fi. Disable Wi-Fi (cellular on) with "Reconnect when network changes" enabled.
2. Expect _Reconnecting…_ then _Connected_ with a fresh handshake within ~30 s.
3. Repeat in reverse (cellular → Wi-Fi).

## 8. Tunnel failure / failover

1. Connect. On the server: `sudo systemctl stop wg-quick@wg0`.
2. Within ~3 min (stale handshake) the app must enter _Reconnecting…_ with backoff.
3. Register a second server; the app must land on it if policy allows.

## 9. Kill switch (Android-managed)

Settings → Network → VPN → AJBOI VPN → enable **Always-on VPN** and **Block connections
without VPN**. Then:

1. Force-stop the app → traffic must be blocked, not leaked.
2. Reboot → the OS should bring the tunnel up (auto-connect must be enabled).

## 10. Secret hygiene

```bash
adb logcat -c && adb shell am force-stop com.ajboi.vpn.debug
adb logcat | grep -iE "privatekey|preshared|psk|bearer|token=" | grep -v "AjboiSecureStore"
```

Only the sanitised "profile unreadable (…)" warning may appear. Any base64 key = **fail**.

## 11. Background & battery

1. Connect, background the app, lock the screen for 15 min.
2. Connection must persist (foreground service, ongoing notification).
3. `adb shell dumpsys batterystats com.ajboi.vpn.debug | head -50` — record mAh and wakeups.
4. Expectation: low single-digit %/hour; the monitor loop is 3 s and the app does no polling
   when disconnected.

## 12. Doze / reboot

1. Enable auto-connect, let the device doze overnight, then interact.
2. After reboot with Always-on VPN configured, the tunnel may be restored by the OS; without
   it the app must not claim to be connected.

## Recording results

Copy `docs/TEST_RESULTS.md`, add a section per run with: device model, Android version, APK
SHA-256, control-plane commit, server id, and pass/fail plus the observed evidence.
