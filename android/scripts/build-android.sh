#!/usr/bin/env bash
# =============================================================================
#  AJ Movie AI — reproducible APK build (no Gradle required)
# =============================================================================
#  This project ships a dependency-free build pipeline so the APK can be produced on
#  machines where Gradle/Maven/Google's SDK servers are unreachable.
#
#  Pipeline:
#    aapt2 (res + manifest)  ->  kotlinc (Kotlin/JVM 1.8)  ->  D8/R8 (dex)
#      ->  zip into APK  ->  apksigner (v2 + v3 signature)
#
#  Toolchain (auto-downloaded, cached, all from public package registries):
#    JDK 17+ runtime ................ pypi  jdk4py           (free, Temurin build)
#    Kotlin 2.x compiler ............ npm   kotlin-compiler
#    aapt2 (x86_64 linux) ........... npm   aaptjs3
#    android.jar (API 34), d8.jar,
#    apksigner.jar, debug.keystore .. npm   @drxiaozhi/minapk
#
#  Usage:
#    scripts/build-android.sh                 # release APK (R8 optimised)
#    scripts/build-android.sh debug           # debug APK (no shrinking, debuggable)
#    scripts/build-android.sh release --no-r8 # release signing, no shrinking
#
#  Env overrides: AJ_TOOLCHAIN, JAVA_HOME, ANDROID_JAR, AAPT2
# =============================================================================
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_DIR="$REPO_ROOT/app"
VARIANT="${1:-release}"
NO_R8="${2:-}"
TOOLCHAIN="${AJ_TOOLCHAIN:-$HOME/.cache/aj-toolchain}"
mkdir -p "$TOOLCHAIN"

PACKAGE="${AJ_PACKAGE:-ai.ajmovie.assistant}"
VERSION_CODE=1
VERSION_NAME="1.0.0"
MIN_SDK=26
TARGET_SDK=34
PKG="ai.ajmovie.assistant"

log() { printf '\033[1;35m[build]\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m[build:error]\033[0m %s\n' "$*" >&2; exit 1; }

# ----------------------------------------------------------------- 1. toolchain
if [ -n "${JAVA_HOME:-}" ] && [ -x "${JAVA_HOME}/bin/java" ]; then
  JAVA="$JAVA_HOME/bin/java"; KEYTOOL="$JAVA_HOME/bin/keytool"
else
  if ! python3 -c "import jdk4py" >/dev/null 2>&1; then
    log "installing JDK runtime (pypi: jdk4py)"
    pip3 install --quiet --break-system-packages jdk4py 2>/dev/null \
      || pip3 install --quiet --user jdk4py 2>/dev/null \
      || die "could not install jdk4py (set JAVA_HOME to a JDK 17+ instead)"
  fi
  JDK_HOME="$(python3 -c 'import jdk4py;print(jdk4py.JAVA_HOME)')"
  JAVA="$JDK_HOME/bin/java"; KEYTOOL="$JDK_HOME/bin/keytool"
fi
[ -x "$JAVA" ] || die "no java executable"
export PATH="$(dirname "$JAVA"):$PATH"   # kotlinc's launcher needs `java` on PATH
log "java: $("$JAVA" -version 2>&1 | head -1)"

KOTLINC="$TOOLCHAIN/kotlinc/bin/kotlinc"
STDLIB="$TOOLCHAIN/kotlinc/lib/kotlin-stdlib.jar"
if [ ! -x "$KOTLINC" ]; then
  log "downloading Kotlin compiler (npm: kotlin-compiler)"
  url=$(curl -s "https://registry.npmjs.org/kotlin-compiler" \
    | python3 -c "import json,sys;d=json.load(sys.stdin);v=d['dist-tags']['latest'];print(d['versions'][v]['dist']['tarball'])")
  curl -sL "$url" -o "$TOOLCHAIN/kotlinc.tgz"
  mkdir -p "$TOOLCHAIN/kotlinc-tmp"
  tar xzf "$TOOLCHAIN/kotlinc.tgz" -C "$TOOLCHAIN/kotlinc-tmp"
  mv "$TOOLCHAIN/kotlinc-tmp/package" "$TOOLCHAIN/kotlinc"
  rm -rf "$TOOLCHAIN/kotlinc-tmp" "$TOOLCHAIN/kotlinc.tgz"
fi
log "kotlinc: $("$KOTLINC" -version 2>&1 | head -1)"

ANDROID_JAR="${ANDROID_JAR:-$TOOLCHAIN/android/android.jar}"
D8_JAR="$TOOLCHAIN/android/d8.jar"
SIGNER_JAR="$TOOLCHAIN/android/apksigner.jar"
DEBUG_KEYSTORE="$TOOLCHAIN/android/debug.keystore"

if [ ! -f "$ANDROID_JAR" ] || [ ! -f "$D8_JAR" ] || [ ! -f "$SIGNER_JAR" ]; then
  log "downloading Android build tools (npm: @drxiaozhi/minapk)"
  mkdir -p "$TOOLCHAIN/android"
  url=$(curl -s "https://registry.npmjs.org/@drxiaozhi%2fminapk" \
    | python3 -c "import json,sys;d=json.load(sys.stdin);v=d['dist-tags']['latest'];print(d['versions'][v]['dist']['tarball'])")
  curl -sL "$url" -o "$TOOLCHAIN/minapk.tgz"
  tar xzf "$TOOLCHAIN/minapk.tgz" -C "$TOOLCHAIN" package/tools/android.jar package/tools/d8.jar \
      package/tools/apksigner.jar package/tools/debug.keystore package/tools/ecj-3.45.0.jar
  mv "$TOOLCHAIN/package/tools/"* "$TOOLCHAIN/android/"
  rm -rf "$TOOLCHAIN/package" "$TOOLCHAIN/minapk.tgz"
fi

AAPT2="${AAPT2:-$TOOLCHAIN/aapt2}"
if [ ! -x "$AAPT2" ]; then
  log "downloading aapt2 (npm: aaptjs3)"
  url=$(curl -s "https://registry.npmjs.org/aaptjs3" \
    | python3 -c "import json,sys;d=json.load(sys.stdin);v=d['dist-tags']['latest'];print(d['versions'][v]['dist']['tarball'])")
  curl -sL "$url" -o "$TOOLCHAIN/aaptjs3.tgz"
  tar xzf "$TOOLCHAIN/aaptjs3.tgz" -C "$TOOLCHAIN" package/bin/x64/linux/aapt2
  cp "$TOOLCHAIN/package/bin/x64/linux/aapt2" "$TOOLCHAIN/aapt2"
  chmod +x "$TOOLCHAIN/aapt2"
  rm -rf "$TOOLCHAIN/package" "$TOOLCHAIN/aaptjs3.tgz"
fi
log "aapt2: $("$AAPT2" version | head -1)"

# --------------------------------------------------------------- 2. clean build
BUILD="$REPO_ROOT/build/$VARIANT"
rm -rf "$BUILD"
mkdir -p "$BUILD/res" "$BUILD/gen" "$BUILD/classes" "$BUILD/dex"

log "variant=$VARIANT  code=$VERSION_CODE name=$VERSION_NAME  min=$MIN_SDK target=$TARGET_SDK"

# ------------------------------------------------------------------ 3. resource
log "aapt2 compile"
"$AAPT2" compile --dir "$APP_DIR/res" -o "$BUILD/res/resources.zip"

log "aapt2 link"
"$AAPT2" link \
  -o "$BUILD/base.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$APP_DIR/AndroidManifest.xml" \
  --java "$BUILD/gen" \
  --min-sdk-version "$MIN_SDK" \
  --target-sdk-version "$TARGET_SDK" \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME" \
  --auto-add-overlay \
  "$BUILD/res/resources.zip"

# ---------------------------------------------------------------- 4. Kotlin src
log "kotlinc"
SOURCE_LIST="$BUILD/sources.txt"
find "$APP_DIR/src/main/kotlin" -name '*.kt' | sort > "$SOURCE_LIST"
[ -s "$SOURCE_LIST" ] || die "no Kotlin sources found"
echo "  $(wc -l < "$SOURCE_LIST") files"

set +e
"$KOTLINC" \
  -no-stdlib -no-reflect -nowarn \
  -classpath "$ANDROID_JAR:$STDLIB" \
  -jvm-target 1.8 \
  -d "$BUILD/classes" \
  @"$SOURCE_LIST" > "$BUILD/kotlinc.log" 2>&1
KOTLINC_STATUS=$?
set -e
if [ $KOTLINC_STATUS -ne 0 ]; then
  grep -E "error:" "$BUILD/kotlinc.log" | head -40
  die "kotlinc failed ($KOTLINC_STATUS errors) — full log: $BUILD/kotlinc.log"
fi
grep -E "warning:" "$BUILD/kotlinc.log" | head -5 || true

# pack classes into a jar (D8/R8 prefer archives)
python3 - "$BUILD/classes" "$BUILD/classes.jar" <<'PY'
import os, sys, zipfile
src, dst = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as z:
    for root, _dirs, files in os.walk(src):
        for f in files:
            p = os.path.join(root, f)
            z.write(p, os.path.relpath(p, src))
PY

# ---------------------------------------------------------------------- 5. dex
if [ "$VARIANT" = "release" ] && [ "$NO_R8" != "--no-r8" ]; then
  log "R8 (release shrink/optimise)"
  "$JAVA" -cp "$D8_JAR" com.android.tools.r8.R8 \
    --release --min-api "$MIN_SDK" --lib "$ANDROID_JAR" \
    --pg-conf "$APP_DIR/proguard-rules.pro" \
    --output "$BUILD/dex" \
    "$BUILD/classes.jar" "$STDLIB" > "$BUILD/dex.log" 2>&1 || true
  grep -E "^(Error|error)" "$BUILD/dex.log" | head -20 || true
else
  log "D8 (dex)"
  "$JAVA" -cp "$D8_JAR" com.android.tools.r8.D8 \
    --min-api "$MIN_SDK" --lib "$ANDROID_JAR" \
    --output "$BUILD/dex" \
    "$BUILD/classes.jar" "$STDLIB" > "$BUILD/dex.log" 2>&1 || true
  grep -E "^(Error|error)" "$BUILD/dex.log" | head -20 || true
fi
[ -f "$BUILD/dex/classes.dex" ] || die "dex generation failed"

# ------------------------------------------------------------------- 6. package
log "packaging"
cp "$BUILD/base.apk" "$BUILD/unsigned.apk"
( cd "$BUILD/dex" && zip -q -X "$BUILD/unsigned.apk" classes.dex )
if [ -f "$BUILD/dex/classes2.dex" ]; then
  ( cd "$BUILD/dex" && zip -q -X "$BUILD/unsigned.apk" classes2.dex )
fi

# ---------------------------------------------------------------------- 7. sign
DIST="$REPO_ROOT/dist"
mkdir -p "$DIST"
if [ "$VARIANT" = "release" ]; then
  KEYSTORE="${AJ_KEYSTORE:-$REPO_ROOT/keystore/aj-release.jks}"
  STOREPASS="${AJ_KEYSTORE_PASS:-ajmovieai}"
  if [ ! -f "$KEYSTORE" ]; then
    log "creating release keystore at $KEYSTORE (password: \$AJ_KEYSTORE_PASS)"
    mkdir -p "$(dirname "$KEYSTORE")"
    "$KEYTOOL" -genkeypair -v -keystore "$KEYSTORE" -alias ajmovieai \
      -keyalg RSA -keysize 4096 -validity 10950 \
      -storepass "$STOREPASS" -keypass "$STOREPASS" \
      -dname "CN=AJ Movie AI, OU=Mobile, O=AJ, L=Lagos, C=NG" >/dev/null 2>&1
  fi
  APK="$DIST/aj-movie-ai-$VERSION_NAME-release.apk"
  "$JAVA" -jar "$SIGNER_JAR" sign \
    --ks "$KEYSTORE" --ks-pass "pass:$STOREPASS" --key-pass "pass:$STOREPASS" \
    --ks-key-alias ajmovieai --min-sdk-version "$MIN_SDK" \
    --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true \
    --out "$APK" "$BUILD/unsigned.apk" 2>&1 | grep -v -E "WARNING|^$" || true
else
  APK="$DIST/aj-movie-ai-$VERSION_NAME-debug.apk"
  "$JAVA" -jar "$SIGNER_JAR" sign \
    --ks "$DEBUG_KEYSTORE" --ks-pass pass:android --key-pass pass:android \
    --ks-key-alias androiddebugkey --min-sdk-version "$MIN_SDK" \
    --out "$APK" "$BUILD/unsigned.apk" 2>&1 | grep -v -E "WARNING|^$" || true
fi

# ------------------------------------------------------------------- 8. verify
log "verifying signature"
"$JAVA" -jar "$SIGNER_JAR" verify --min-sdk-version "$MIN_SDK" --verbose "$APK" 2>&1 \
  | grep -v -E "WARNING|^$" | sed 's/^/  /' | head -12

"$AAPT2" dump badging "$APK" 2>/dev/null | head -4 | sed 's/^/  /'
SIZE=$(du -h "$APK" | cut -f1)
log "APK ready: $APK ($SIZE)"
echo "$APK"
