#!/usr/bin/env bash
# AJ VIDEO PLAYER - manual offline build pipeline (aapt2 -> javac -> d8 -> zipalign -> apksigner)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
SDK="${SDK:-/tmp/sdk}"
JDK="${JDK:-/tmp/jdk}"
BT="$SDK/build-tools/36.1.0"
PLATFORM="$SDK/platforms/android-37.0"
AJ="$PLATFORM/android.jar"
export PATH="$JDK/bin:$PATH"

OUT="$ROOT/build"
GEN="$OUT/gen"
CLASSES="$OUT/classes"
DEX="$OUT/dex"
KS="$ROOT/keystore.jks"

rm -rf "$OUT"
mkdir -p "$GEN" "$CLASSES" "$DEX"

echo "== [1/7] aapt2 compile =="
"$BT/aapt2" compile --dir "$ROOT/res" -o "$OUT/res.zip"

echo "== [2/7] aapt2 link =="
"$BT/aapt2" link \
  -o "$OUT/base.apk" \
  --manifest "$ROOT/AndroidManifest.xml" \
  -I "$AJ" \
  --java "$GEN" \
  --min-sdk-version 24 \
  --target-sdk-version 36 \
  --version-code 5 \
  --version-name "1.0.4" \
  "$OUT/res.zip"

echo "== [3/7] javac =="
find "$ROOT/src" "$GEN" -name '*.java' > "$OUT/sources.txt"
wc -l < "$OUT/sources.txt" | tr -d ' ' | sed 's/^/source files: /'
"$JDK/bin/javac" --release 11 -encoding UTF-8 -classpath "$AJ" -d "$CLASSES" @"$OUT/sources.txt"

echo "== [4/7] d8 =="
"$BT/d8" --lib "$AJ" --min-api 24 --output "$DEX" $(find "$CLASSES" -name '*.class')

echo "== [5/7] package =="
cp "$OUT/base.apk" "$OUT/unaligned.apk"
python3 - "$OUT" <<'PY'
import sys, zipfile, os
out = sys.argv[1]
apk = os.path.join(out, 'unaligned.apk')
dex = os.path.join(out, 'dex', 'classes.dex')
with zipfile.ZipFile(apk, 'a', zipfile.ZIP_DEFLATED) as z:
    z.write(dex, 'classes.dex', compress_type=zipfile.ZIP_STORED)
print('packaged classes.dex')
PY

echo "== [6/7] zipalign =="
"$BT/zipalign" -f -p 4 "$OUT/unaligned.apk" "$OUT/aligned.apk"

echo "== [7/7] sign =="
if [ ! -f "$KS" ]; then
  "$JDK/bin/keytool" -genkeypair -v \
    -keystore "$KS" -storepass ajvideo123 -keypass ajvideo123 \
    -alias ajvideo -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=AJ Video Player, OU=Mobile, O=AJ, L=Lagos, ST=Lagos, C=NG"
fi
"$BT/apksigner" sign \
  --ks "$KS" --ks-pass pass:ajvideo123 --key-pass pass:ajvideo123 \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out "$ROOT/release/AJ-Video-Player-v1.0.4.apk" "$OUT/aligned.apk"

echo "== verify =="
"$BT/apksigner" verify --print-certs "$ROOT/release/AJ-Video-Player-v1.0.4.apk" | head -5
ls -la "$ROOT/release/AJ-Video-Player-v1.0.4.apk"
echo "BUILD OK"
