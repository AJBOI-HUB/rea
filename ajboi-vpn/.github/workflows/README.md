# CI

`backend.yml` runs the full server-side suite (41 control-plane tests, 5 agent tests, the
live end-to-end run, and the RFC 7748 key check) plus the Android build.

The `android` job is the one that produces an APK: it installs JDK 17, the Android SDK with
NDK 27 and CMake (required because the WireGuard tunnel library compiles `wg-go` from source),
runs the JVM unit tests, assembles the debug APK, lints, and uploads the APK as an artifact.

If you only need the server side, run the `backend` job's steps locally — they need nothing
beyond Node 22 and Python 3.
