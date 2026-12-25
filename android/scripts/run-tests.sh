#!/usr/bin/env bash
# JVM unit tests for the platform-independent caption logic.
set -euo pipefail
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TOOLCHAIN="${AJ_TOOLCHAIN:-$HOME/.cache/aj-toolchain}"

log() { printf '\033[1;36m[tests]\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m[tests:error]\033[0m %s\n' "$*" >&2; exit 1; }

if [ -n "${JAVA_HOME:-}" ] && [ -x "${JAVA_HOME}/bin/java" ]; then
  JAVA="$JAVA_HOME/bin/java"
else
  python3 -c "import jdk4py" >/dev/null 2>&1 || pip3 install --quiet --break-system-packages jdk4py \
    || die "install jdk4py or set JAVA_HOME"
  JAVA="$(python3 -c 'import jdk4py;print(jdk4py.JAVA_HOME)')/bin/java"
fi
export PATH="$(dirname "$JAVA"):$PATH"

KOTLINC="$TOOLCHAIN/kotlinc/bin/kotlinc"
[ -x "$KOTLINC" ] || die "kotlinc not found — run scripts/build-android.sh once to bootstrap the toolchain"

OUT="$REPO_ROOT/build/tests"
rm -rf "$OUT"
mkdir -p "$OUT/classes"

# Only pure-Kotlin sources (no android.* imports) can run on a plain JVM.
PURE_SOURCES=$(grep -L "import android" \
  "$REPO_ROOT"/app/src/main/kotlin/ai/ajmovie/assistant/core/*.kt \
  "$REPO_ROOT"/app/src/main/kotlin/ai/ajmovie/assistant/capture/WavEncoder.kt 2>/dev/null || true)

log "compiling $(echo "$PURE_SOURCES" | wc -l) core sources + tests"
"$KOTLINC" -nowarn -jvm-target 1.8 -d "$OUT/classes" \
  $PURE_SOURCES "$REPO_ROOT/tests/src/JvmTests.kt" 2>&1 | grep -v "^warning:" || true
[ -f "$OUT/classes/ai/ajmovie/assistant/tests/JvmTestsKt.class" ] || die "test compilation failed"

log "running tests"
"$JAVA" -cp "$OUT/classes:$TOOLCHAIN/kotlinc/lib/kotlin-stdlib.jar" ai.ajmovie.assistant.tests.JvmTestsKt
