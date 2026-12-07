# AJBOI VPN release shrinking rules.

# WireGuard tunnel library talks to its native wg-go backend through JNI and reflection-free
# public API; keep the backend classes and native entry points.
-keep class com.wireguard.android.backend.** { *; }
-keep class com.wireguard.config.** { *; }
-keep class com.wireguard.crypto.** { *; }
-keepclassmembers class * implements com.wireguard.android.backend.Tunnel { *; }

# kotlinx.serialization uses generated serializers.
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.**
-keepclassmembers class com.ajboi.vpn.data.** {
    *** Companion;
    kotlinx.serialization.KSerializer serializer(...);
}
-keepclasseswithmembers class com.ajboi.vpn.data.** {
    kotlinx.serialization.KSerializer serializer(...);
}

# Coroutines internals referenced from service callbacks.
-dontwarn kotlinx.coroutines.**
