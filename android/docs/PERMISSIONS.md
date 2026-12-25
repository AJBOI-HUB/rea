# Permissions

AJ Movie AI asks for nine Android permissions and one special app access. Each one is tied to a
feature you actually use; nothing is requested "just in case", there is no account and no
analytics SDK. All of them are declared in `app/AndroidManifest.xml`.

## Special app access (not a normal permission)

| Item | Why | If you refuse |
| --- | --- | --- |
| **Display over other apps** (`SYSTEM_ALERT_WINDOW`) | The entire product is an overlay: the draggable bubble, the control panel, and the caption layer drawn on top of other apps. Android only grants this through *Settings → Apps → Special access → Display over other apps*. | The floating assistant cannot start. You can still use the built-in player with subtitles and the subtitle library/translator, but not over third-party apps. |

The app opens that settings page for you and re-checks on resume; the service refuses to start
(and says so) instead of running invisibly.

## Runtime permissions

| Permission | Why it exists | If you deny |
| --- | --- | --- |
| `RECORD_AUDIO` (microphone) | The *Microphone* audio source: the recogniser needs the film's sound. | Captions cannot start in microphone mode. The app shows a message and a shortcut to grant it. *Internal audio* capture does not need the microphone permission on Android 10+ (it needs the screen-capture consent instead). |
| `POST_NOTIFICATIONS` (Android 13+) | The foreground-service notification is the only way to stop a running assistant, and Android may kill an un-notified foreground service. | The assistant still runs, but you cannot stop it from the notification shade and the system is more likely to kill it in the background. |

## Foreground service permissions

| Permission | Why |
| --- | --- |
| `FOREGROUND_SERVICE` | Required on Android 9+ for any long-running service. |
| `FOREGROUND_SERVICE_MICROPHONE` | Required on Android 14+ while the microphone is being recorded. |
| `FOREGROUND_SERVICE_MEDIA_PROJECTION` | Required on Android 14+ while screen capture (used here only to obtain internal audio) is active. |
| `FOREGROUND_SERVICE_DATA_SYNC` | The service starts in this mode (no privileged access needed) and switches to the microphone/projection types only when those resources are actually used, so the notification is accurate. |

## Normal permissions (granted at install, no prompt)

| Permission | Why |
| --- | --- |
| `INTERNET` | Only if you choose a cloud engine or an online translator. The default *Microphone + on-device recogniser* path works with the network off. |
| `ACCESS_NETWORK_STATE` | To skip cloud requests and tell you why, instead of hanging, when there is no connection. |
| `MODIFY_AUDIO_SETTINGS` | Lets the capture engine pick a sane audio route; no audio is modified or recorded beyond the caption stream. |
| `WAKE_LOCK` | Keeps the CPU awake long enough to finish a caption segment while the screen dims. |
| `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` | Optional prompt in Diagnostics: aggressive Chinese OEM battery managers kill overlay services. Declining changes nothing else. |

## Consents that are not permissions

| Consent | When | Refusal |
| --- | --- | --- |
| **Screen capture** (`MediaProjection`) | Only for *Audio source → Internal audio*. Android shows its own dialog naming the app; nothing is stored or transmitted — the projection is used solely to build an `AudioPlaybackCapture` `AudioRecord`. | Internal audio does not start; the app falls back to a clear message and you can use the microphone instead. |
| **Screen-capture notification** (`mediaProjection` foreground type) | While internal capture runs, Android shows a permanent notification and a "stop sharing" control. This is a platform requirement; the app does not draw your screen. | Same as above. |

## What the app never asks for

`CAMERA`, `READ_/WRITE_EXTERNAL_STORAGE`, `MANAGE_EXTERNAL_STORAGE`, `READ_PHONE_STATE`,
`ACCESS_FINE_LOCATION`, `QUERY_ALL_PACKAGES`, contacts, SMS, calendar, call logs, accessibility
service, device-admin, `CAPTURE_AUDIO_OUTPUT` (privileged, impossible for normal apps) and
`CAPTURE_VIDEO_OUTPUT`. Files are read through the Storage Access Framework (a file you pick
yourself) and written through `MediaStore.Downloads`, which needs no storage permission on
Android 10+.

`<queries>` in the manifest lists exactly three intent shapes: the speech-recognition service, the
"recognize speech" activity, and video MIME types — nothing that enumerates your installed apps.

## Where permissions are inspected in-app

* **Diagnostics → Permissions matrix** — live status of every item above with a one-tap fix.
* **Floating setup** and **Home** — the two gates (overlay + microphone) plus a start button that
  explains what is missing.
* **Onboarding** — the same list, in plain language, on first launch.
