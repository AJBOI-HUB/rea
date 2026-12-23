# AJ Studio

Discover. Download. Listen. Anywhere.

AJ Studio is an Android app that finds openly licensed music, saves it to the phone and plays it without internet. It only downloads tracks whose source and licence both allow it.

## Get the APK

1. Open [Actions → AJ Studio](https://github.com/AJBOI-HUB/rea/actions/workflows/aj-studio.yml) while signed in to GitHub, and pick the newest finished run.
2. Under **Artifacts**, download **aj-studio-apk** and unzip it.
3. Install `aj-studio-arm64-v8a.apk`. Use `aj-studio-armeabi-v7a.apk` only on older 32-bit phones.

The workflow runs when a pull request or `main` changes `aj-studio/`. Once it is on `main` you can also press **Run workflow**.

The APK is signed with the public debug key from the Expo template. That is fine for your own phone. For the Play Store, create your own key and set it as the release `signingConfig`.

## Build it yourself

You need Node 22.13 or newer, JDK 17 and the Android SDK (Android Studio installs it).

```bash
cd aj-studio
npm ci
npm run prebuild
cd android && ./gradlew :app:assembleRelease
```

APKs appear in `android/app/build/outputs/apk/release/`. To develop on a connected phone, run `npm run android`. Expo Go can't run the app because it has its own native code.

`android/` is generated. Change `app.json`, `plugins/` or `modules/` instead.

## Where the music comes from

| Source                    | Key needed | Downloads                                                                                                 |
| ------------------------- | ---------- | --------------------------------------------------------------------------------------------------------- |
| Internet Archive          | No         | Netlabel and Free Music Archive items with a Creative Commons or public-domain licence                    |
| Internet Archive concerts | No         | Preview only, because these recordings are offered for streaming                                          |
| Jamendo                   | Free ID    | Only when the artist allows downloads                                                                     |
| Openverse                 | No         | Preview only. It lists Jamendo tracks without saying if downloads are allowed. Not used with a Jamendo ID |

The Free Music Archive has no public API that we found, so the app uses the copies preserved at the Internet Archive.

ccMixter was tried and left out. Its search API is open, but its server refuses audio requests that don't come from its own pages (HTTP 403), and it answers large searches with errors. Getting round that would mean faking where the request comes from.

These catalogues hold independent music. Well-known commercial songs won't be there, and Amapiano is close to absent, so that page also shows related South African styles under their own heading.

### Add songs you already have

Tap the folder button on **Downloads**, or **Library → Add songs from this phone**, and pick audio files. Press and hold the first one to pick several. AJ Studio copies each song into its own folder, so it still plays if the original is moved or deleted, and works with playlists, favourites, search and offline playback. Removing it from the app never touches the original.

Android's own file picker is used, so the app only sees the files you choose. A copy takes the same space again.

### Add Jamendo

1. Create a free app at [devportal.jamendo.com](https://devportal.jamendo.com/) and copy its client ID.
2. Paste it in **Settings → Jamendo** in the app. It is stored in Android's encrypted storage.

To build an ID into the APK, add a repository variable named `JAMENDO_CLIENT_ID`, or copy `.env.example` to `.env` for local builds. A client ID inside an APK can be read by anyone. Never put a client secret there.

## How it works

| Folder                       | Purpose                                                                |
| ---------------------------- | ---------------------------------------------------------------------- |
| `modules/aj-native/android/` | Kotlin download engine, song import, foreground service, Media3 player |
| `src/catalog/`               | One client per source, and the combined search                         |
| `src/domain/`                | Licence rules and the check that decides if a track may be downloaded  |
| `src/db/`                    | SQLite schema and every query                                          |
| `src/downloads/`             | Download records, duplicates, Wi-Fi rule, recovery after a restart     |
| `src/player/`                | Queue, and choosing the local file over the stream                     |
| `src/screens/`, `src/ui/`    | Interface                                                              |

A download is marked complete only after its size, its checksum (when the source publishes one) and its audio have been checked on disk. Two run at a time. Interrupted files continue from the same byte when the server supports it.

Music is stored in the app's private folder. Uninstalling the app deletes it.

### Permissions

Internet and network state, notifications, foreground service (downloads and playback), and wake lock. The app doesn't ask for access to your files (it only gets the songs you pick), contacts, location or microphone.

## Tests

| Command                             | What it runs                                                                                                                  |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`                 | TypeScript                                                                                                                    |
| `npm test`                          | Licence rules, source parsing, database, downloads and queue logic                                                            |
| `npm run test:native`               | The real Kotlin download engine against a local HTTPS server that drops, changes and breaks files. Needs Python 3 and OpenSSL |
| `python3 tests/device/run.py <apk>` | Drives the real app on an emulator with `adb root`: search, download, offline and background playback, restart, failures      |
| `npm run test:live`                 | Searches the real catalogues and downloads real tracks                                                                        |

### Results on 23 December 2026

- TypeScript: no errors.
- Unit tests: 56 of 56 passed.
- Kotlin download engine on a desktop JVM: 16 of 16 passed.
- Kotlin type check against the Android 36, Media3 1.9.1 and Expo sources: no errors. A few AndroidX classes were hand-written stand-ins.
- Production JavaScript bundle and Android project generation: both succeeded.
- Interface: every main screen was opened in a desktop browser with sample catalogue answers and a simulated downloader and player.

- GitHub Actions built the APKs.
- Live catalogues: search, a full download matched to its published checksum, preview streams, collections, genres and Jamendo's rejection of a bad key all passed.
- Emulators running Android 11, 14 and 16, with the real APK and real music: all nine steps passed on each ([run](https://github.com/AJBOI-HUB/rea/actions/runs/51375867295)). The test starts the app, searches, downloads a song and checks the file, confirms a preview-only track can't be saved, makes a playlist, restarts with no network, plays the saved song offline, keeps playing with the screen off, answers media keys, and shows and recovers from a failed download.

Not tested on a device: a physical phone, pausing and resuming a download by hand (covered by the Kotlin engine tests), lock-screen buttons by touch, Jamendo with a real client ID, and very long listening sessions.

## Known limits

- Some Android makers stop background apps. If music or downloads stop with the screen off, exclude AJ Studio from battery optimisation.
- Android 15 and newer limit download services to six hours a day in the background. Unfinished downloads continue when the app is opened.
- Force-stopping the app pauses downloads until it is opened again.
- Download links are checked for permission when a track is found. If an artist changes the licence later, saved tracks keep the licence shown when they were downloaded.
