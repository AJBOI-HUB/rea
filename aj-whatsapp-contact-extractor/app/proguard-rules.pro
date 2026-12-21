# AJ WhatsApp Contact Extractor - ProGuard rules
# The app keeps contacts data on-device and does not obfuscate model classes used by Room.
-keep class com.aj.whatsappextractor.domain.model.** { *; }
-keep class com.aj.whatsappextractor.data.local.** { *; }
-keepattributes *Annotation*
