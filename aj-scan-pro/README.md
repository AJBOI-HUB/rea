# AJ SCAN PRO

**AJ STUDIOS · Your Documents. Your Control.**

AJ SCAN PRO is an isolated, native Android application project in this repository. It is built with Kotlin and Jetpack Compose and is designed to keep document capture, OCR, PDF operations, and the private library on the device. It does not require an account or declare the `INTERNET` permission.

> **Delivery status:** a debug APK was built, package-verified, installed, and launched in an Android 35 emulator by GitHub Actions; the unit-test task also passed. Download the `aj-scan-pro-debug-apk` artifact from the [successful Android APK run](https://github.com/AJBOI-HUB/rea/actions/runs/51823743154); it includes the APK and verification report. This is a functional-core milestone, not the complete feature set in the product brief. Only a basic install/launch smoke test was performed—no camera/PDF/OCR feature QA, airplane-mode OCR check, physical-device testing, or release signing—so do not treat it as release-ready. See [Build and QA](docs/BUILD_AND_QA.md) for exact checks and remaining work.

## Implemented in this milestone

- CameraX live camera preview, explicit manual capture, multi-page scan session, page removal/reordering, image editor with a draggable rectangular crop, rotation, exposure/contrast controls, and Original/Auto/Document/B&W/Grayscale/High Contrast/Photo filters.
- Offline printed-text OCR through the **bundled** ML Kit Latin recognizer. OCR runs on device; recognized text can be edited, saved to Room, searched, copied, shared, and exported as TXT.
- App-private persistent document storage and Room metadata for imported PDFs/images, scans, and generated PDFs. Import/export uses Android's Storage Access Framework rather than broad storage permissions.
- Local A4 PDF generation from scans, selected images, and text; PDF merge, page extraction, PDF-to-JPG conversion, and a lazy page-at-a-time local PDF viewer.
- A drawn signature studio that exports a signed **copy** with an adjustable-size/position visual signature stamp on the last page. A reusable signature can be saved locally; this is not a certificate-backed cryptographic signature.
- Document search across filenames and saved OCR text, recent/all documents, favorites, simple categories, name/date/size/type sorting, grid/list view, rename, and confirmed delete.
- PIN-gated vault: salted PBKDF2-HMAC-SHA256 PIN verifier, AES-256-GCM encrypted vault files with the data key held in Android Keystore, and a five-minute in-app unlock timeout.
- Onboarding, dark/light/system theme choice, storage overview, temporary-file cleanup, AJ STUDIOS identity, and privacy information.

## Build prerequisites

- Android Studio with Android SDK Platform **35** and Build Tools installed.
- JDK **17**.
- Gradle **8.9** or a compatible Android Studio-managed Gradle installation.
- A build-time connection to Google Maven and Maven Central for the first dependency download. The installed app does not need internet for its essential features.

Install Gradle 8.9, or configure Android Studio to use a local Gradle 8.9 distribution (this project intentionally does not check in the binary wrapper JAR). Open `aj-scan-pro/` and sync with that Gradle installation, then run the `app` configuration on an Android 8.0+ device. For command-line builds from this directory:

```bash
gradle :app:assembleDebug
```

The debug APK will be at `app/build/outputs/apk/debug/app-debug.apk` (application ID `com.ajstudios.ajscanpro.debug`). Install it with:

```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

A release build needs an owner-managed signing configuration/keystore; none is included. No APK or signing key is checked into this repository. This subproject does not currently include a Gradle wrapper JAR.

## Dependency overview

Versions are pinned in `gradle/libs.versions.toml`.

| Component | Dependency | Version | Role |
|---|---|---:|---|
| Android Gradle Plugin | `com.android.application` | 8.7.3 | Android build |
| Kotlin / Compose compiler | Kotlin Android + Compose plugins | 2.0.21 | Kotlin and Compose compilation |
| KSP | `com.google.devtools.ksp` | 2.0.21-1.0.28 | Room code generation |
| AndroidX Core KTX | `androidx.core:core-ktx` | 1.15.0 | Android compatibility helpers |
| Activity Compose | `androidx.activity:activity-compose` | 1.10.0 | Compose activity integration |
| Jetpack Compose | Compose BOM | 2024.12.01 | UI, Material 3, graphics, previews and extended Material icons |
| Navigation Compose | `androidx.navigation:navigation-compose` | 2.8.5 | Functional app navigation |
| Room | `androidx.room:*` | 2.6.1 | Local metadata persistence |
| CameraX | `androidx.camera:*` | 1.4.1 | Camera preview and capture |
| ML Kit Text Recognition | `com.google.mlkit:text-recognition` | 16.0.1 | Bundled on-device Latin OCR model |
| ExifInterface | `androidx.exifinterface:exifinterface` | 1.3.7 | Image orientation handling |
| Android framework | `PdfDocument`, `PdfRenderer`, `AndroidKeyStore` | Platform | PDF generation/rendering and vault key storage |
| JUnit | `junit:junit` | 4.13.2 | Local unit tests |

## Privacy model

- The manifest intentionally has no internet permission.
- The app manifest declares `CAMERA` and removes the merged `INTERNET` permission. The verified APK also contains dependency-merged `ACCESS_NETWORK_STATE` (read-only connectivity state) and AndroidX's package-scoped dynamic-receiver permission; none grants Internet access. Camera access is requested only when the user opens the scanner. Files are selected through Android's document picker.
- Documents are copied into app-private storage and do not leave the device through app code. Sharing/export only happens after the user explicitly selects that action.
- Vault files are encrypted with AES-GCM and a Keystore-held key; the PIN is stored only as a salted PBKDF2 verifier. Losing the PIN, app data, or Keystore key can make vault contents unrecoverable. There is no cloud recovery path.

## Important implementation limits

This milestone deliberately does **not** present controls that do not work. It does not yet implement automatic document-edge detection/capture, perspective warp, sharpness/shadow/background removal, PDF bookmarks/text selection/annotations/passwords/metadata editing, non-A4 page setup, PDF page rotation/deletion/reordering, biometric unlock, folders, duplicate detection, batch rename, QR/barcode scanning, or WorkManager jobs/progress/cancellation. Merge, extraction, and signature export rasterize PDF pages; they preserve visible page content but not original vector/text editability. OCR is bundled for Latin-script recognition; additional language packs are not included.

See [docs/BUILD_AND_QA.md](docs/BUILD_AND_QA.md) for verification status, installation details, manual test cases, and the full limitations list.
