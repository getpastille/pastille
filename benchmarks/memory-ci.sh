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
  # Told to quit while not running, AppleScript may start the app first: only a running one is told.
  [[ -z "$(pids)" ]] && return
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

# The history: the benchmark's 1,000 copies (copies.js, as the Mac tests read it), its images left
# out, in clear: the app opens a history in clear and seals it at its next save, with its own key.
log "history: the benchmark's 1,000 copies"
rm -rf "$DATA"
mkdir -p "$DATA"
node -e '
  const {readFileSync, writeFileSync} = require("node:fs");
  const copies = require("node:vm").runInNewContext(readFileSync("copies.js", "utf8"))(1000);
  const now = Date.now();
  const items = copies.filter(c => typeof c.text === "string").map((c, i) => ({id: `c${i}`, kind: "text", text: c.text,
    hash: `h${i}`, createdAt: now - i * 600000, app: {name: "Mail", bundle: "com.apple.mail"}}));
  writeFileSync(process.argv[1], JSON.stringify({items, boards: [{id: "favoris", name: "Favoris", items: []}]}));
  console.log(`${items.length} copies written`);
' "$DATA/state.json"
# Its own settings, and updates as a person who said yes has them, last checked now: none runs here.
printf '{"lang":"en","openShortcut":"Cmd+Ctrl+V","openAtLogin":false,"keepDays":0,"hideSecrets":true}\n' > "$DATA/settings.json"
defaults write "$BUNDLE" SUEnableAutomaticChecks -bool true
defaults write "$BUNDLE" SULastCheckTime -date "$(date -u '+%Y-%m-%d %H:%M:%S +0000')"

# Started as its own program (open -g -a gave LaunchServices error -10810 on the runner, saying no
# more): what it says goes to a log, shown if it does not stay up.
APP_LOG=${MEMORY_CI_APP_LOG:-out/memory-ci-app.log}
mkdir -p "$(dirname "$APP_LOG")"
"$APP/Contents/MacOS/Pastille" --hidden > "$APP_LOG" 2>&1 &
started() {
  for _ in $(seq 50); do [[ -n "$(pids)" ]] && return 0; sleep 0.2; done
  return 1
}
gone() {
  log "Pastille Bench $1"; tail -40 "$APP_LOG"
  codesign -dv --verbose=2 "$APP" 2>&1 | tail -8
  report=$(ls -t "$HOME"/Library/Logs/DiagnosticReports/*Pastille* 2>/dev/null | head -1 || true)
  if [[ -n "$report" ]]; then head -c 6000 "$report"; fi
  exit 1
}
started || gone "did not start"
sleep 3
[[ -n "$(pids)" ]] || gone "stopped right after starting"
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
[[ -n "$(pids)" ]] || gone "stopped while in use"
# Measured on the history it was given: one it could not open would be set aside, and weigh nothing.
if compgen -G "$DATA/state.json.unreadable*" >/dev/null; then log "the app could not open the history"; exit 1; fi
exit "$over"
