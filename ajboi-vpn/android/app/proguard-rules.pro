# AJBOI VPN release shrinking rules.
#
# The app keeps no reflection-driven model layer: JSON is parsed by hand in net/Json.kt and
# preferences are plain SharedPreferences keys, so none of our own classes need an explicit
# keep rule. What must survive R8 is the WireGuard tunnel library, which reaches its native
# wg-go backend through JNI and is bound by the system from the manifest.

-keep class com.wireguard.android.backend.** { *; }
-keep class com.wireguard.config.** { *; }
-keep class com.wireguard.crypto.** { *; }
-keepclassmembers class * implements com.wireguard.android.backend.Tunnel { *; }

# VpnService implementations are instantiated by the framework, never by name in our code.
-keep class * extends android.net.VpnService { *; }
-keep class * extends android.app.Service { *; }
-keep class * extends android.content.BroadcastReceiver { *; }

# Coroutines internals referenced from service coroutines.
-dontwarn kotlinx.coroutines.**

# Keep source-file and line information so a crash report is actionable without a mapping hunt.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
