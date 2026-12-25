# Room and ML Kit use generated/reflective components retained by their own consumer rules.
# Keep local document metadata models stable for Room schema processing.
-keep class com.ajstudios.ajscanpro.data.** { *; }
