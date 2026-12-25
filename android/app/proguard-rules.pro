# AJ Movie AI — R8 / ProGuard rules
# Components referenced from AndroidManifest.xml must survive shrinking.
-keep class ai.ajmovie.assistant.app.AjApp { *; }
-keep class ai.ajmovie.assistant.ui.MainActivity { *; }
-keep class ai.ajmovie.assistant.player.PlayerActivity { *; }
-keep class ai.ajmovie.assistant.capture.ProjectionConsentActivity { *; }
-keep class ai.ajmovie.assistant.overlay.FloatingAssistantService { *; }

# Keep public API of framework-facing classes (reflection by the platform)
-keep class * extends android.app.Activity { *; }
-keep class * extends android.app.Service { *; }
-keep class * extends android.view.View { public <init>(...); }

# Kotlin metadata is useful for stack traces and never harmful.
-keep class kotlin.Metadata { *; }
-dontwarn kotlin.**
-dontwarn org.jetbrains.annotations.**

# Keep recogniser callbacks / anonymous listeners used through interfaces
-keepclassmembers class * implements android.speech.RecognitionListener { *; }

# Keep enum valueOf/values (used by our persistence layer)
-keepclassmembers enum * {
    public static **[] values();
    public static ** valueOf(java.lang.String);
}

# Enums persisted by name (Prefs / JSON) — constant names must not be renamed,
# otherwise EngineMode.valueOf("DEVICE") breaks in release builds.
-keep enum ai.ajmovie.assistant.core.EngineMode { *; }
-keep enum ai.ajmovie.assistant.core.AudioSource { *; }
-keep enum ai.ajmovie.assistant.core.SubtitleMode { *; }
-keep enum ai.ajmovie.assistant.core.SubtitleAnchor { *; }
-keep enum ai.ajmovie.assistant.overlay.AssistantPanel$StylePreset { *; }

# Keep annotation/attribute metadata that Kotlin relies on at runtime.
-keepattributes RuntimeVisibleAnnotations,RuntimeInvisibleAnnotations,AnnotationDefault,Signature,Exceptions
