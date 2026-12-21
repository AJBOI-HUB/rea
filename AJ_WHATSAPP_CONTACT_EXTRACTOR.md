# AJ WhatsApp Contact Extractor

A complete, legitimate Android application that scans the device's local contacts,
detects WhatsApp / WhatsApp Business linked numbers via the public
`ContactsContract` API, and exports **only verified** WhatsApp numbers to CSV,
TXT and VCF.

> This branch (`arena/8b978509-rea`) hosts the full project under
> [`aj-whatsapp-contact-extractor/`](aj-whatsapp-contact-extractor/).

## Highlights
- Real contact scanning + E.164 normalization (libphonenumber) + de-duplication.
- WhatsApp detection using only `ContactsContract.Data` WhatsApp MIME types
  (`com.whatsapp` / `com.whatsapp.w4b`). No private DB, no servers.
- Dashboard, results, history, settings, and a manual-verification fallback.
- On-device only — the app has **no INTERNET permission**.
- Exports contain ONLY confirmed WhatsApp contacts.

## Documentation
- Project README: [`aj-whatsapp-contact-extractor/README.md`](aj-whatsapp-contact-extractor/README.md)
- Testing report: [`aj-whatsapp-contact-extractor/TESTING_REPORT.md`](aj-whatsapp-contact-extractor/TESTING_REPORT.md)
- Build CI workflow: [`aj-whatsapp-contact-extractor/.github/workflows/aj-whatsapp-build.yml`](.github/workflows/aj-whatsapp-build.yml)
- Executed validation harness: [`aj-whatsapp-contact-extractor/tools/verify/`](aj-whatsapp-contact-extractor/tools/verify/)

> Build note: the APK is produced with Android Studio / local Gradle / GitHub
> Actions (where enabled). See the README and TESTING_REPORT for details on the
> build-environment constraint encountered while assembling this deliverable.
