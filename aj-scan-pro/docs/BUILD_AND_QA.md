# Build, QA and Known Limitations

## Status — verified debug build

A GitHub-hosted Android build completed successfully on 2026-12-25. Open the [successful AJ SCAN PRO Android APK run](https://github.com/AJBOI-HUB/rea/actions/runs/51823743154) (or the [workflow runs page](https://github.com/AJBOI-HUB/rea/actions/workflows/aj-scan-pro-android.yml)) and download the `aj-scan-pro-debug-apk` artifact. The ZIP contains the installable debug APK, a build report with APK size and SHA-256, APK verification details, and build/test diagnostics. The workflow retains artifacts for 90 days.

- **APK build:** succeeded with Gradle 8.9, JDK 17, Android SDK Platform 35, and Build Tools 35.0.0. The artifact APK is `aj-scan-pro/app/build/outputs/apk/debug/app-debug.apk` and has application ID `com.ajstudios.ajscanpro.debug`.
- **Artifact verification:** `aapt` confirmed package `com.ajstudios.ajscanpro.debug` (`0.1.0-debug`), camera permission, and absence of `INTERNET`; the APK archive passed `unzip -t`. Its merged manifest also includes dependency-provided `ACCESS_NETWORK_STATE` and AndroidX's package-scoped dynamic-receiver permission; neither is an Internet permission. The debug runtime dependency graph contains `com.google.mlkit:text-recognition:16.0.1`, the bundled Latin/English OCR artifact. The APK measured **63,017,698 bytes (60.1 MiB)**; SHA-256: `f18a3de10660af1ee0fc3bff7480fa2462a7a1f130b6e44c87f0856de75c141c`. The downloadable build report carries the same metadata.
- **Emulator smoke:** on an API 35 x86_64 Google APIs emulator, the workflow installed the APK, started `MainActivity`, confirmed the app process remained alive, and saw no fatal `AndroidRuntime` exception.
- **Unit tests:** `:app:testDebugUnitTest` passed in the same run.
- **Local build environment:** this checkout still has no Java/JDK, Gradle, Android SDK, `adb`, emulator, or attached Android device. The direct local `gradle :app:assembleDebug` attempt failed with `gradle: command not found` (exit 127); no Gradle wrapper JAR is checked in. The APK is an Actions artifact, not committed to the source tree.
- **Not performed:** feature-level camera capture, PDF/OCR flow, or airplane-mode/OCR first-run checks; physical-device QA; and release signing. The emulator result above is only an install/launch smoke check, not comprehensive device QA. Do not treat the debug build as release-ready until those checks are completed.

The CI build and static source/XML/configuration checks establish compilation and package-level checks, not device runtime behavior or forensic/privacy guarantees. Use the test matrix below before distributing a release.

## Build and install

1. Install Android Studio, JDK 17, Android SDK Platform 35, and Build Tools 35.x.
2. Install Gradle 8.9 and configure Android Studio to use that local distribution; this project does not check in the binary Gradle wrapper JAR. Open the `aj-scan-pro/` folder and sync. The first sync needs access to Google Maven and Maven Central to fetch the pinned dependencies.
3. Run the `app` configuration on Android 8.0/API 26 or newer, or from a terminal inside `aj-scan-pro/` run:

   ```bash
   gradle :app:assembleDebug
   ```

4. Install the debug artifact on a connected device:

   ```bash
   adb install -r app/build/outputs/apk/debug/app-debug.apk
   ```

   The debug application ID is `com.ajstudios.ajscanpro.debug`. To install a signed release build, configure a private signing key locally; never add that key or passwords to source control.

## Dependencies and offline behavior

The actual dependency versions are in `gradle/libs.versions.toml`. The English/Latin OCR implementation uses `com.google.mlkit:text-recognition:16.0.1`, the bundled-model artifact (not the Play-services download-on-demand artifact). OCR calls ML Kit's local Text Recognition API; no app network permission or online endpoint is present. This offline claim is source/dependency-derived and still needs airplane-mode verification on a built APK.

Gradle's initial dependency download is a **build-time** network requirement. That is separate from using the installed app. No web service or registration is wired into the application.

## Feature QA matrix

Every row below is **not executed** in this environment. The right-hand column is a proposed device test, not a pass claim.

| Area | Source path present | Device check still required |
|---|---|---|
| Camera capture | `ScannerScreen.kt`, `ImageProcessor.kt` | Grant camera access; capture a printed page; inspect orientation, focus and saved result. |
| Crop and filters | `ImageEditorScreen.kt`, `ImageProcessor.kt` | Drag each crop corner, rotate, adjust light/contrast, compare all seven filters, save and reopen. |
| Multi-page scan | Scanner route in `AppNavigation.kt` | Capture 3 pages; reorder, remove one, finish; reopen the generated PDF and verify order/count. |
| Offline OCR | `OcrEngine.kt`, `DocumentDetailScreen.kt` | Enable airplane mode before first launch; OCR printed English on a photo and a multi-page PDF; edit, save, search, copy, share and TXT export. |
| PDF creation/viewer | `PdfEngine.kt`, `PdfViewerScreen.kt` | Create from images and text; reopen; navigate a large PDF and confirm pages are rendered on demand. |
| Merge/extract | `PdfEngine.kt`, `DocumentRepository.kt` | Merge two multi-page PDFs; verify total pages. Extract `1, 3-4`; verify order and source immutability. |
| PDF to images | `PdfEngine.kt`, `DocumentRepository.kt` | Convert a multi-page PDF and open each generated JPG. |
| Signature | `SignatureScreen.kt`, `PdfEngine.kt` | Draw, save/reuse, choose size/placement, sign a multi-page PDF; verify only a new copy is created and signature appears on the last page. |
| Room persistence | `DocumentDatabase.kt` | Force-stop/restart; verify titles, favorites, categories and OCR remain. |
| Vault | `VaultManager.kt`, `VaultScreen.kt` | Create PIN, move a file, inspect the private document directory for absence of original/thumbnail, force-stop, unlock, restore, and test timeout/reset. |
| SAF export | `AppNavigation.kt`, `DocumentRepository.kt` | Export PDF, image and OCR text to user-selected storage and reopen the copies. |
| Offline/no upload | `AndroidManifest.xml` | Inspect merged manifest for no INTERNET permission; repeat core tasks with airplane mode enabled and monitor network traffic. |
| Resource limits | PDF/image processing code | On a 6 GB ARM64 phone, try large photos/PDFs and multi-page OCR; record peak memory, latency and thermal behavior. |

The project includes local unit tests for PBKDF2 verifier comparison and page-range parsing under `app/src/test/`. They passed with `gradle :app:testDebugUnitTest` in the linked CI run; after setting up a local toolchain, they can also be rerun with that command.

## Known limitations — do not market as complete

### Scanner and image processing

- Capture is manual. The corner guide is visual only; there is no automatic edge detection or auto-capture.
- Crop is a movable/resizable axis-aligned rectangle, not a four-corner perspective transform. Rotation is 90-degree increments.
- Implemented filters are pixel/color-matrix adjustments. Sharpness, shadow removal, adaptive background cleanup and perspective correction are absent.
- The processed scan is saved; a separate original-preservation UI/workflow is not implemented.

### OCR

- Latin-script bundled model only. Other languages and explicit language pack downloads are not included.
- PDF OCR renders each page locally and adds page labels to the extracted text; it does not create a searchable-text PDF layer.
- OCR progress/cancellation and a background WorkManager pipeline are not implemented. PDF OCR is capped at 300 pages per run.

### PDF

- Creation uses A4 portrait pages with fit-to-page placement. Custom sizes, orientation, margin/quality controls and compression settings are not exposed.
- Merge, extraction, PDF-to-image, and signature export render source pages to bitmaps and create a new image-based PDF. This can increase file size and removes selectable/vector content and source metadata.
- The signature is a visible hand-drawn image stamp, not a certificate-backed cryptographic PDF signature.
- The viewer renders pages as images with lazy list items and offers page jump/night inversion. PDF text selection/search, bookmarks, freehand/highlight annotations, page rotation/deletion/reordering, password/encryption operations, metadata editing and split-by-file workflows are not implemented.
- PDF operations do not currently include explicit progress, cancellation, or a WorkManager queue. Very large files must be tested on target hardware.

### Organization, vault and settings

- Categories are a fixed simple list, not user-created folders. There is no multi-select, copy, batch rename, duplicate-hash detection, or QR/barcode tool.
- The vault uses a 6–12 digit PIN verifier and Android Keystore AES-GCM key. Biometric authentication and biometric settings are not implemented. The UI timeout is five minutes. Deleting a plaintext file from flash storage is not a forensic secure-erase guarantee.
- Forgetting the PIN, clearing app data, or uninstalling may permanently strand vault data. There is no recovery key/cloud recovery. Users should export important documents before changing devices.
- Theme, storage overview, temporary cleanup, OCR language explanation, and privacy information are present. Default quality/save-location/biometric settings are not.

## Before a release

- Build and install a debug APK with the pinned toolchain.
- Run unit and instrumentation tests; add instrumentation coverage for database persistence, CameraX, PDF operations and Keystore vault behavior.
- Execute all offline and device checks in the matrix, including Android 8, current Android, and a 6 GB ARM64 device.
- Fix accessibility, lifecycle, memory, cancellation, and large-document issues discovered on hardware.
- Review dependency licenses and the merged manifest; configure private release signing and provide a human-reviewed privacy/security assessment.
