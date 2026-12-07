# Third-party licences

AJBOI VPN bundles or links the following components. Full licence texts ship with each
dependency; this list is the attribution required by those licences.

## Android application

| Component                                                                   | Version                | Licence                                       |
| --------------------------------------------------------------------------- | ---------------------- | --------------------------------------------- |
| `com.wireguard.android:tunnel` (WireGuard for Android, `wg-go`, `wg-tools`) | 1.0.20231018           | Apache-2.0, © WireGuard LLC                   |
| Kotlin standard library, kotlinx.coroutines, kotlinx.serialization          | 2.1.10 / 1.9.0 / 1.7.3 | Apache-2.0, © JetBrains s.r.o.                |
| AndroidX core-ktx, activity-compose, lifecycle-*                            | 1.15.0 / 1.9.3 / 2.8.7 | Apache-2.0, © The Android Open Source Project |
| Jetpack Compose (ui, material3, material-icons-extended)                    | BOM 2024.12.01         | Apache-2.0, © The Android Open Source Project |
| `androidx.security:security-crypto`                                         | 1.1.0-alpha06          | Apache-2.0, © The Android Open Source Project |
| `androidx.datastore:datastore-preferences`                                  | 1.1.1                  | Apache-2.0, © The Android Open Source Project |

The WireGuard tunnel library compiles the upstream userspace implementation (`wg-go`, derived
from `wireguard-go`) and `wireguard-tools` at build time via CMake. Both are GPL-2.0
(`wireguard-tools`) and MIT (`wireguard-go`) upstream; the packaging and JNI glue in the
tunnel AAR are Apache-2.0. Review these licences before distributing a modified build.

## Control plane and agent

| Component                                        | Version | Licence    |
| ------------------------------------------------ | ------- | ---------- |
| Fastify                                          | 5.12.8  | MIT        |
| `@fastify/static`                                | 8.x     | MIT        |
| Node.js built-ins (`node:sqlite`, `node:crypto`) | Node 22 | MIT        |
| TypeScript (build-time only)                     | 5.7.x   | Apache-2.0 |

## Exit node

| Component                                                  | Licence                            |
| ---------------------------------------------------------- | ---------------------------------- |
| WireGuard (`wireguard-tools`, kernel module)               | GPL-2.0 (tools) / GPL-2.0 (kernel) |
| BoringTun (userspace WireGuard, dev + optional production) | BSD-3-Clause, © Cloudflare, Inc.   |
| Caddy                                                      | Apache-2.0                         |
| dnsmasq                                                    | GPL-2.0 / GPL-3.0                  |

If you distribute AJBOI VPN binaries, comply with GPL-2.0 for the WireGuard tools and dnsmasq
components you ship, and include this attribution in the app's About → Open-source licenses.
