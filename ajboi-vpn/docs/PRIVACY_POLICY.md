# AJBOI VPN — Privacy Policy

**Effective:** 2026-12-07
**Data controller:** the operator of the AJBOI VPN service you are connecting to.
**Contact:** privacy@ajboi.vpn

## 1. What the app collects

Nothing that identifies you.

- **No account.** No email, phone number or name is required or stored.
- **No analytics.** The APK contains no analytics, crash-reporting or advertising SDK.
- **No browsing history.** Destinations you visit are not recorded on the device or the server.
- **No device fingerprint.** No IMEI, Android ID, advertising ID, MAC address or contacts.

On first connect the app creates a **random device identity**: a 128-bit device id and a
256-bit bearer token. Both are stored on the device, sealed with an Android Keystore AES-256-GCM
key. The control plane stores only the SHA-256 hash of the token.

## 2. What the service stores

| Data                              | Why                                                            | Retention                                      |
| --------------------------------- | -------------------------------------------------------------- | ---------------------------------------------- |
| Device id + token hash            | Authenticate peer requests, rate-limit abuse, allow revocation | Until the device is revoked or data is purged  |
| WireGuard **public** key per peer | Configure the exit node                                        | Until the lease expires or is released         |
| Assigned tunnel address           | Route traffic back to your device                              | Same as the lease (12 h, renewable)            |
| Per-peer byte counters            | Capacity planning and enforcing fair use                       | Aggregate only, not linked to destinations     |
| Admin audit entries               | Accountability for operator actions                            | 300 most recent entries shown; prune to policy |

**Never stored:** WireGuard private keys, destination IPs, DNS queries, packet contents,
session content, or the sites you visit.

## 3. What the exit server can see

Traffic leaves the internet from the exit node, so that server can observe the destination
IP and port of your connections, plus volume and timing. This is inherent to any VPN exit.
AJBOI does not log these destinations, and the exit node has no packet-inspection tooling
installed by this project.

## 4. Key handling

- Your WireGuard private key is generated on your device and never leaves it. The service
  holds only your public key.
- Server private keys stay on each server (mode 600) and are never exposed by any API.
- Agent tokens are hashed at rest in the control plane.

## 5. Legal requests

The operator can disclose what is in the table in §2 — device ids, public keys, counters — and
nothing more. There is no browsing history or traffic content to produce, because none is
collected.

## 6. Your controls

- **Disconnect:** releases the peer lease immediately; the tunnel address returns to the pool.
- **Clear app data:** destroys the device identity and the encrypted profile. There is no
  account to delete.
- **Revocation:** an operator can revoke a device, which invalidates its token and drops its peers.

## 7. Children

The service is not directed at children under 13.

## 8. Honest limits of a VPN

A VPN hides your IP address from the sites you visit and encrypts traffic between your device
and the exit node. It does **not** make you anonymous: accounts you are signed into, browser
fingerprints, and correlation of traffic before and after the tunnel can still identify you.
It also does not protect you from malware on your own device.

## 9. Changes

Material changes will be published here and in the app's About screen with a new effective date.
