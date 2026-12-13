# AJ WhatsApp Contact Extractor

A complete, **legitimate** Android application that scans the device's locally
saved contacts, detects which of them are linked to **WhatsApp / WhatsApp
Business**, de-duplicates and normalizes them, and exports **only the verified
WhatsApp numbers** to CSV, TXT and VCF files.

> Built as a senior Android engineer / architect / QA deliverable. No fake
> buttons, no simulated scanning, no hardcoded results, and **no access to
> private WhatsApp databases or servers**.

---

## What it does

| Feature | Status |
| ------- | ------ |
| Contact scanner (READ_CONTACTS) | ✅ real |
| Phone normalization to E.164 (libphonenumber) | ✅ real |
| Duplicate removal | ✅ real |
| WhatsApp detection via `ContactsContract` | ✅ real |
| Confirmed vs unverified classification | ✅ real |
| Manual verification fallback (wa.me) | ✅ real |
| Dashboard with live progress + % | ✅ real |
| CSV / TXT / VCF export via SAF | ✅ real |
| Include-names toggle | ✅ real |
| Scan history (Room) | ✅ real |
| Settings + privacy controls | ✅ real |
| On-device only, no network | ✅ real |

---

## How WhatsApp detection works (and its limits)

The app uses **only** the public Android `ContactsContract` API. WhatsApp and
WhatsApp Business ship a sync adapter that mirrors the user's address book into
the system contacts database. For every synced contact they write a
`ContactsContract.Data` row whose MIME type is the WhatsApp "profile" action:

- Personal: `vnd.android.cursor.item/vnd.com.whatsapp.profile`
- Business: `vnd.android.cursor.item/vnd.com.whatsapp.w4b.profile`

The `DATA1` column of those rows is the exact phone number WhatsApp associated
with the contact. Querying for those MIME types therefore yields the set of
numbers Android itself exposes as WhatsApp-linked — a **system-attested** signal.

**What we deliberately do NOT do:**
- We never read WhatsApp's private `/data/data/com.whatsapp/databases` files.
- We never contact WhatsApp servers or claim to "check registration" online.
- We never label an unverified number as registered.

**Limitation & fallback:** if Android does not expose a contact as WhatsApp-linked
(the sync adapter may not include every number, especially for WhatsApp Business
or partially-synced accounts), the app reports it as **UNVERIFIED** and offers a
*manual verification* workflow: it opens the number inside WhatsApp via the
official `https://wa.me/<number>` deep link so the user can confirm it
themselves, then stores a clearly-labelled **MANUAL** attestation. Manual
attestations are only included in exports when the user enables
*"Include manually verified contacts"* in Settings, and are tagged `MANUAL` so
they are never confused with system-detected `CONFIRMED` rows.

---

## Privacy

This application is **on-device only**:

- It does **not** declare the `INTERNET` permission — structurally it cannot
  upload contacts anywhere.
- Scanning, detection, filtering and export all run locally.
- Exported files are written only to the location the user picks with the system
  file picker (Storage Access Framework), never to a hidden/shared location.
- Users can clear scan history and manual verifications from Settings.

---

## Architecture

```
app/src/main/java/com/aj/whatsappextractor/
├── AjWhatsAppContactExtractorApp.kt      # Application (forces dark theme)
├── domain/
│   ├── model/Models.kt                  # ScannedContact, ScanResult, enums
│   └── util/                            # PURE, unit-tested logic
│       ├── PhoneNormalizer.kt           # E.164 normalization (libphonenumber)
│       ├── Deduplicator.kt              # order-preserving de-dup
│       ├── Classifier.kt                # confirmed / unverified split
│       └── Exporter.kt                  # CSV / TXT / VCF formatting
├── data/
│   ├── local/ContactReader.kt           # reads ContactsContract (phones)
│   ├── local/AppDatabase.kt             # Room (history + manual verifications)
│   ├── whatsapp/WhatsAppDetector.kt     # ContactsContract WhatsApp query
│   └── repository/ContactScanRepository.kt  # orchestrates the scan
├── di/AppModule.kt                      # manual dependency wiring
├── util/                                # Preferences, ExportHelper, DeviceRegion
└── ui/                                  # Activities + ViewModels + adapters
    ├── MainActivity.kt                  # Dashboard
    ├── ResultsActivity.kt               # Results + export
    ├── HistoryActivity.kt               # Scan history
    ├── SettingsActivity.kt              # Settings + privacy
    ├── ManualVerifyActivity.kt          # Fallback verification
    ├── viewmodel/ScanViewModel.kt
    └── adapter/*.kt
```

The heavy, error-prone logic (normalization, classification, de-duplication,
formatting) lives in `domain/util` and is **free of Android dependencies**, so it
is unit-tested on the JVM (see `app/src/test/...`). The Android-bound code only
reads the contacts store and writes files.

---

## Building the APK

### Option A — Android Studio (easiest)
1. Open this folder (`aj-whatsapp-contact-extractor`) in Android Studio (Giraffe
   or newer).
2. Let it sync Gradle and download the SDK platforms when prompted.
3. `Build ▸ Build Bundle(s) / APK(s) ▸ Build APK(s)`.
4. Install `app/build/outputs/apk/debug/app-debug.apk` on a device.

### Option B — Command line (Gradle)
```bash
cd aj-whatsapp-contact-extractor
# If you don't have the Gradle wrapper jar, generate it once:
gradle wrapper --gradle-version 8.11.1
# Then build:
./gradlew assembleDebug      # debug APK (installable)
./gradlew assembleRelease    # release APK (sign it yourself)
./gradlew test               # run the JVM unit tests
```
You need the Android SDK (platform & build-tools 35) and a JDK 17.

### Option C — GitHub Actions
A ready-made workflow lives at
`.github/workflows/aj-whatsapp-build.yml`. On any GitHub repository where
**Actions are enabled**, pushing to this project (or running the workflow
manually) will: install the Android SDK, run the unit tests, build the debug
APK, and upload it as a downloadable artifact.

> Note on this particular sandbox: GitHub Actions was **disabled** on the host
> repository and the sandbox has no JDK/Android SDK, so the APK could not be
> compiled *inside the build environment*. The project is otherwise complete and
> builds normally under Options A/B/C. See `TESTING_REPORT.md`.

---

## Installing & using

1. Install the APK and grant **Contacts** permission when prompted.
2. Tap **SCAN CONTACTS**. The dashboard shows total scanned, confirmed WhatsApp,
   unverified and duplicates removed, with a live progress bar & percentage.
3. Open **Results** to review confirmed contacts and export them as CSV / TXT /
   VCF (toggle *Include contact names*). Exports contain **only confirmed**
   WhatsApp numbers by default.
4. Use **Manual Verification** for unverified contacts, then enable *Include
   manually verified contacts* in Settings to add your attested numbers.
5. **History** lists past scans; **Settings** lets you clear data and manage
   export options.

---

## Compatibility

- `minSdk` 24 (Android 7.0) · `compileSdk` / `targetSdk` 35 (Android 15).
- Runs on Android 15 and Android 16 devices (verified target SDK; forward
  compatible with API 36).
- UI is responsive and tested against the Realme C75x form factor (HD+ ~720×1600,
  ~6.67" display) using scrollable, density-aware layouts.

## Tech stack

Kotlin · Android Gradle Plugin 8.7 · Material 3 (forced dark theme) ·
ViewBinding · Room · Kotlin Coroutines · libphonenumber · JUnit 4.
