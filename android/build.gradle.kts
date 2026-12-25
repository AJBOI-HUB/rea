// AJ Movie AI — optional Gradle build.
//
// The APKs that ship with this project were produced by scripts/build-android.sh, which needs
// nothing but a JDK (it downloads kotlinc / aapt2 / d8 / apksigner from public registries).
// These Gradle files exist so the same sources open directly in Android Studio.
//
// Notes:
//  * AGP 7.4.2 is used on purpose: app/AndroidManifest.xml keeps the legacy `package`
//    attribute that aapt2 needs for the script build, and AGP 8 removed support for it.
//  * Sources live in app/src/main/kotlin and resources in app/res, so the source sets below
//    point Gradle at those folders instead of the conventional src/main layout.
plugins {
    id("com.android.application") version "7.4.2" apply false
    id("org.jetbrains.kotlin.android") version "1.9.22" apply false
}
