#!/usr/bin/env bash
# Measures Pastille alone, on the Mac in use, without getting in the way: "Pastille Bench" (the
# released app, built with --bench) has its own history, its own key and its own pasteboard, so the
# installed Pastille and the person's clipboard are never touched. Appends to benchmarks/out/pastille.tsv.
#   1. history: 1,000 copies through the same recording code as real copies, on Bench's private
#      pasteboard; made once (~10 min, in the background) and kept in out/bench-history/.
#   2. at rest, in the background: startup, memory, CPU, network, disk, app size. Nothing on screen.
#   3. on screen: palette opening and search press keys and capture the screen, so they wait until
#      nobody has touched the Mac for AWAY_SECONDS, no video holds the screen awake, the screen is
#      unlocked; at the first key or mouse move they stop, and resume at the next absence.
#   4. each measure with a budget (budgets.json) is checked: the script fails when one is over.
#   benchmarks/pastille.sh [--rebuild] [--new-history]
set -euo pipefail
cd "$(dirname "$0")"
ROOT=$PWD/..
BUNDLE=io.github.perloudo.pastille-bench
APP=$ROOT/macos/build/Pastille\ Bench.app
DATA="$HOME/Library/Application Support/$BUNDLE"
KEPT=out/bench-history
OUT=${OUT:-out/pastille.tsv}
HOTKEY=ctrl+cmd+v
AWAY_SECONDS=${AWAY_SECONDS:-300}
STARTUP_RUNS=${STARTUP_RUNS:-10}
PALETTE_RUNS=${PALETTE_RUNS:-20}
SEARCH_RUNS=${SEARCH_RUNS:-5}
SEARCHES=(185 350 571)
STAMP=$(date '+%Y-%m-%dT%H:%M')
mkdir -p out

log() { echo "[$(date '+%H:%M:%S')] $*"; }
record() { printf '%s\t%s\t%s\t%s\t%s\n' "$STAMP" "Pastille" "$1" "$2" "$3" >> "$OUT"; }
# Records a measure that has a budget in budgets.json, and says when it is over.
over_budget=0
record_within() {  # metric value budget-key
  local budget
  budget=$(node -p "require('./budgets.json').$3")
  record "$1" 1 "$2"
  if awk -v v="$2" -v b="$budget" 'BEGIN {exit !(v > b)}'; then log "over budget: $1 is $2, the budget $3 is $budget"; over_budget=1; fi
}
pids() { pgrep -f "Pastille Bench.app/Contents/MacOS/" || true; }
launch() { open -g -a "$APP" --args --hidden; for _ in $(seq 50); do [[ -n "$(pids)" ]] && return; sleep 0.2; done; }
quit() {
  osascript -e "tell application id \"$BUNDLE\" to quit" >/dev/null 2>&1 || true
  for _ in $(seq 50); do [[ -z "$(pids)" ]] && return; sleep 0.2; done
  pkill -f "Pastille Bench.app/Contents/MacOS/" || true; sleep 1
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
cpu_seconds() {
  local pid
  for pid in $(pids); do ps -o cputime= -p "$pid"; done |
    awk -F'[:.]' '{s += $(NF-2) * 60 + $(NF-1) + $NF / 100} END {printf "%.2f", s}'
}

# The Mac does not go to sleep while this runs (the screen may); it can again once it ends.
caffeinate -i -w $$ &

# --- Tools and app
[[ -x out/timing && out/timing -nt timing.swift ]] || swiftc -O -o out/timing timing.swift
[[ -x out/copier && out/copier -nt copier.swift ]] || swiftc -O -o out/copier copier.swift
if [[ " $* " == *" --rebuild "* || ! -d $APP ]]; then log "building Pastille Bench"; "$ROOT/macos/scripts/build-app.sh" --bench >/dev/null; fi
quit

# Its own settings: a shortcut of its own (the installed app keeps its own), and updates as a
# person who said yes has them, last checked now, so that none runs while it is measured.
settings() {
  mkdir -p "$DATA"
  printf '{"lang":"fr","openShortcut":"Cmd+Ctrl+V","openAtLogin":false,"keepDays":0,"hideSecrets":true}\n' > "$DATA/settings.json"
  defaults write "$BUNDLE" SUEnableAutomaticChecks -bool true
  defaults write "$BUNDLE" SULastCheckTime -date "$(date -u '+%Y-%m-%d %H:%M:%S +0000')"
}

# --- 1. History
if [[ " $* " == *" --new-history "* || ! -f $KEPT/state.json ]]; then
  log "history: 1,000 copies on Bench's own pasteboard (~10 min)"
  rm -rf "$DATA"; settings; launch; sleep 5
  [[ -f out/corpus-1000.jsonl ]] || { node corpus.mjs > out/corpus.jsonl; head -1000 out/corpus.jsonl > out/corpus-1000.jsonl; }
  PASTEBOARD=$BUNDLE out/copier out/corpus-1000.jsonl 0.6 > out/bench-copier.log
  sleep 5; quit
  rm -rf "$KEPT"; ditto "$DATA" "$KEPT"
fi
rm -rf "$DATA"; ditto "$KEPT" "$DATA"; settings

# --- 2. At rest (nothing on screen)
log "startup ×$STARTUP_RUNS"
for run in $(seq "$STARTUP_RUNS"); do
  record startup_ms "$run" "$(out/timing startup "$APP" --hidden || echo NA)"
  sleep 3; quit
done
launch
log "at rest: ${SETTLE_SECONDS:-30} s to settle, ${IDLE_SECONDS:-60} s of CPU"
sleep "${SETTLE_SECONDS:-30}"
record_within idle_memory_mb "$(footprint_mb)" restMemoryMB
before=$(cpu_seconds); sleep "${IDLE_SECONDS:-60}"; after=$(cpu_seconds)
record_within idle_cpu_percent "$(awk -v a="$before" -v b="$after" -v s="${IDLE_SECONDS:-60}" 'BEGIN {printf "%.2f", (b - a) / s * 100}')" restCpuPercent
record network_connections 1 "$(lsof -nP -i -a -p "$(pids | paste -sd, -)" 2>/dev/null | tail -n +2 | wc -l | tr -d ' ')"
record disk_kb 1 "$(du -sk "$DATA" | cut -f1)"
record_within disk_mb "$(du -sk "$DATA" | awk '{printf "%.1f", $1 / 1024}')" diskMBFor1000Copies
record app_kb 1 "$(du -sk "$APP" | cut -f1)"

# --- 3. On screen, only while nobody uses the Mac
last_event=0
# True while nobody is there: no input for AWAY_SECONDS (or since our own last key, once started),
# the screen unlocked and awake, no other app (a video) keeping it awake.
nobody() {
  local idle since
  idle=$(out/timing away) || return 1
  if pmset -g assertions | grep -E 'PreventUserIdleDisplaySleep named' | grep -vq caffeinate; then return 1; fi
  if (( last_event == 0 )); then (( idle >= AWAY_SECONDS )); return; fi
  since=$(( $(date +%s) - last_event ))
  (( idle + 2 >= since ))
}
wait_for_absence() {
  until nobody; do
    if (( last_event != 0 )); then log "someone is back: on-screen runs paused"; last_event=0; fi
    sleep 30
  done
  log "nobody for ${AWAY_SECONDS} s: on-screen runs"
}
on_screen() {  # metric run command…
  local metric=$1 run=$2 value; shift 2
  while :; do
    nobody || wait_for_absence
    value=$("$@" 2>/dev/null) || value=NA
    last_event=$(date +%s)
    if nobody; then record "$metric" "$run" "$value"; sleep 1; return; fi
  done
}
log "palette and search wait until nobody has used the Mac for ${AWAY_SECONDS} s"
caffeinate -d -w $$ &
for run in $(seq "$PALETTE_RUNS"); do on_screen palette_ms "$run" out/timing palette "$BUNDLE" "$HOTKEY"; done
for query in "${SEARCHES[@]}"; do
  for run in $(seq "$SEARCH_RUNS"); do on_screen "search_ms:$query" "$run" out/timing search "$BUNDLE" "$HOTKEY" "$query"; done
done
record_within active_memory_mb "$(footprint_mb)" usedMemoryMB
log "done: $OUT"
exit "$over_budget"
