#!/usr/bin/env bash
# Replays scripted dialogues through the real caption assembly + text composition code and
# prints the caption timeline that the overlay would draw. No device, no emulator.
set -euo pipefail
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TOOLCHAIN="${AJ_TOOLCHAIN:-$HOME/.cache/aj-toolchain}"

log() { printf '\033[1;36m[sim]\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m[sim:error]\033[0m %s\n' "$*" >&2; exit 1; }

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

OUT="$REPO_ROOT/build/sim"
rm -rf "$OUT"
mkdir -p "$OUT/classes"

PURE_SOURCES=$(grep -L "import android" "$REPO_ROOT"/app/src/main/kotlin/ai/ajmovie/assistant/core/*.kt)
log "compiling $(echo "$PURE_SOURCES" | wc -l) core sources + simulation"
"$KOTLINC" -nowarn -jvm-target 1.8 -d "$OUT/classes" $PURE_SOURCES "$REPO_ROOT/tests/src/CaptionSim.kt" 2>&1 \
  | grep -v "^warning:" || true
[ -f "$OUT/classes/ai/ajmovie/assistant/tests/CaptionSimKt.class" ] || die "simulation compilation failed"

"$JAVA" -cp "$OUT/classes:$TOOLCHAIN/kotlinc/lib/kotlin-stdlib.jar" ai.ajmovie.assistant.tests.CaptionSimKt
