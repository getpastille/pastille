#!/usr/bin/env bash
# The app's memory budgets (budgets.json), checked at every change on a Mac with no one at it (CI):
# Pastille Bench (the released app with its own history, key in a file and pasteboard) is built for
# this Mac only, started hidden on the benchmark's 1,000 copies, and measured in the app itself, as
# pastille.sh does: at rest, then after openings and searches (through its pastille-bench:// links,
# which need no key pressed and no permission). Fails when either is over its budget.
#   benchmarks/memory-ci.sh   (SETTLE_SECONDS, 30 by default)
set -euo pipefail
cd "$(dirname "$0")"
ROOT=$PWD/..
BUNDLE=io.github.perloudo.pastille-bench
APP="$ROOT/macos/build/Pastille Bench.app"
DATA="$HOME/Library/Application Support/$BUNDLE"
SETTLE=${SETTLE_SECONDS:-30}

log() { echo "[$(date '+%H:%M:%S')] $*"; }
pids() { pgrep -f "Pastille Bench.app/Contents/MacOS/" || true; }
quit() {
  osascript -e "tell application id \"$BUNDLE\" to quit" >/dev/null 2>&1 || true
  for _ in $(seq 50); do [[ -z "$(pids)" ]] && return; sleep 0.2; done
  pkill -f "Pastille Bench.app/Contents/MacOS/" || true
}
trap quit EXIT
footprint_mb() {
  local total=0 pid kb
  for pid in $(pids); do
    kb=$(footprint "$pid" 2>/dev/null | awk '/phys_footprint:/ {v=$2; u=$3; if (u=="GB") v*=1048576; else if (u=="MB") v*=1024; print int(v); exit}')
    total=$((total + ${kb:-0}))
  done
  awk -v kb="$total" 'BEGIN {printf "%.1f", kb / 1024}'
}
over=0
within() {  # what value budget-key
  local budget
  budget=$(node -p "require('./budgets.json').$3")
  if awk -v v="$2" 'BEGIN {exit !(v > 0)}' && awk -v v="$2" -v b="$budget" 'BEGIN {exit !(v <= b)}'; then
    log "budget: $1 $2 MB (budget $budget MB)"
  else
    log "over budget: $1 is $2 MB, the budget $3 is $budget MB"; over=1
  fi
}

log "building Pastille Bench for $(uname -m)"
ARCHS=$(uname -m) "$ROOT/macos/scripts/build-app.sh" --bench >/dev/null
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$APP"

quit
rm -rf "$DATA"
log "history: the benchmark's 1,000 copies"
# Swift Testing only (a filter that matches no XCTest case ends swift test in an error), and out of
# SwiftPM's sandbox, as npm run macos:test runs it: the history goes to the app's own folder.
# Its output goes to MEMORY_CI_LOG too: CI prints that file in a step of its own when this one fails.
WRITER_LOG=${MEMORY_CI_LOG:-out/memory-ci-writer.log}
mkdir -p "$(dirname "$WRITER_LOG")"
status=0
(cd "$ROOT/macos" && PASTILLE_MEMORY_HISTORY_DIR="$DATA" swift test --disable-sandbox --disable-xctest \
    --filter writeTheBenchmarkHistoryForTheMemoryCheck) > "$WRITER_LOG" 2>&1 || status=$?
echo "swift test ended with $status" >> "$WRITER_LOG"
if (( status != 0 )); then
  tail -30 "$WRITER_LOG"
  log "the history was not written (swift test ended with $status)"
  exit 1
fi
[[ -s "$DATA/state.json" && -s "$DATA/dev.key" ]] || { log "no history written"; exit 1; }
# Its own settings, and updates as a person who said yes has them, last checked now: none runs here.
printf '{"lang":"en","openShortcut":"Cmd+Ctrl+V","openAtLogin":false,"keepDays":0,"hideSecrets":true}\n' > "$DATA/settings.json"
defaults write "$BUNDLE" SUEnableAutomaticChecks -bool true
defaults write "$BUNDLE" SULastCheckTime -date "$(date -u '+%Y-%m-%d %H:%M:%S +0000')"

open -g -a "$APP" --args --hidden
for _ in $(seq 50); do [[ -n "$(pids)" ]] && break; sleep 0.2; done
[[ -n "$(pids)" ]] || { log "Pastille Bench did not start"; exit 1; }
log "at rest: $SETTLE s to settle"
sleep "$SETTLE"
within "memory at rest" "$(footprint_mb)" restMemoryMB

log "in use: 20 openings, each on a search"
for i in $(seq 20); do
  open -g "pastille-bench://search?q=$(( (i * 37) % 1000 ))"
  sleep 1
done
sleep 2
within "memory after use" "$(footprint_mb)" usedMemoryMB
[[ -n "$(pids)" ]] || { log "Pastille Bench stopped while in use"; exit 1; }
# Measured on the history it was given: one it could not open would be set aside, and weigh nothing.
if compgen -G "$DATA/state.json.unreadable*" >/dev/null; then log "the app could not open the history"; exit 1; fi
exit "$over"
