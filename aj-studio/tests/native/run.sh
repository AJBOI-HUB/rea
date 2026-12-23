#!/usr/bin/env bash
# Runs the real Kotlin DownloadEngine and MusicImporter on a desktop JVM against a local HTTPS
# server. Needs only python3, pip and openssl: the Java runtime and the Kotlin
# compiler come from PyPI, so no Android SDK is involved.
set -euo pipefail
cd "$(dirname "$0")/../.."

work=.cache/native
mkdir -p "$work"
if [ ! -d "$work/jdk4py" ]; then
  python3 -m pip download --quiet --no-deps --dest "$work" \
    jdk4py==25.0.5.1 kotlin-jupyter-kernel==0.19.0.944
  for wheel in "$work"/*.whl; do python3 -m zipfile -e "$wheel" "$work"; done
  rm "$work"/*.whl
  chmod +x "$work"/jdk4py/java-runtime/bin/*
  chmod +x "$work"/jdk4py/java-runtime/lib/jspawnhelper 2>/dev/null || true
fi

java="$work/jdk4py/java-runtime/bin/java"
jars="$work/run_kotlin_kernel/jars"
compiler=$(echo "$jars"/kotlin-jupyter-kernel-*-all.jar)
library=$(echo "$jars"/kotlin-stdlib-*.jar):$(echo "$jars"/kotlin-reflect-*.jar)

openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=localhost \
  -addext subjectAltName=DNS:localhost \
  -keyout "$work/key.pem" -out "$work/cert.pem" 2>/dev/null
openssl pkcs12 -export -in "$work/cert.pem" -inkey "$work/key.pem" \
  -out "$work/key.p12" -passout pass:changeit

rm -rf "$work/classes"
engine=modules/aj-native/android/src/main/java/com/ajstudio/core
"$java" --enable-native-access=ALL-UNNAMED -cp "$compiler:$library" \
  org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -nowarn -no-stdlib -no-reflect \
  -jdk-home "$PWD/$work/jdk4py/java-runtime" -jvm-target 17 -cp "$library" \
  -d "$work/classes" tests/native/*.kt "$engine"/{DownloadEngine,MusicFiles,MusicImporter}.kt

"$java" -cp "$work/classes:$library" com.ajstudio.core.DownloadEngineTestKt "$work/key.p12"
