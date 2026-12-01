#!/usr/bin/env bash
# Measures each clipboard manager, one at a time and alone (the others quit), once its history holds
# the corpus (copier.swift). Writes benchmarks/out/results.tsv: app, metric, run, value.
#   benchmarks/measure.sh [app…]          apps: Pastille Maccy Clipy CopyQ (default: all)
# Needs the Accessibility permission for the terminal (it presses the apps' shortcuts).
set -euo pipefail
cd "$(dirname "$0")"
OUT=${OUT:-out/results.tsv}
TIMING=out/timing
[[ -x $TIMING ]] || swiftc -O -o "$TIMING" timing.swift

# name | bundle id | shortcut that shows the history | data folder | search ("no": its history is a
# menu without a search field). PASTILLE_APP measures another build of Pastille than the installed one.
APPS=(
  "Pastille|io.github.perloudo.pastille|shift+cmd+v|$HOME/Library/Application Support/io.github.perloudo.pastille|yes"
  "Maccy|org.p0deje.Maccy|shift+cmd+c|$HOME/Library/Containers/org.p0deje.Maccy/Data/Library/Application Support/Maccy|yes"
  "Clipy|com.clipy-app.Clipy|ctrl+cmd+v|$HOME/Library/Application Support/com.clipy-app.Clipy|no"
  "CopyQ|io.github.hluk.CopyQ|ctrl+alt+v|$HOME/Library/Application Support/copyq|yes"
)
# Old copies of the corpus's first 1,000, far below the first screen: each shows only once searched.
SEARCHES=(185 350 571)
SEARCH_RUNS=${SEARCH_RUNS:-5}
app_path() { if [[ $1 == Pastille && -n "${PASTILLE_APP:-}" ]]; then echo "$PASTILLE_APP"; else echo "/Applications/$1.app"; fi; }
STARTUP_RUNS=${STARTUP_RUNS:-10}
PALETTE_RUNS=${PALETTE_RUNS:-20}

# METRICS limits a run to some of: startup idle palette search footprint (default: all).
wants() { [[ -z "${METRICS:-}" || " $METRICS " == *" $1 "* ]]; }
record() { printf '%s\t%s\t%s\t%s\n' "$1" "$2" "$3" "$4" >> "$OUT"; }
pids() { pgrep -f "$(app_path "$1")/Contents/MacOS/" || true; }

quit_app() {
  osascript -e "tell application id \"$2\" to quit" >/dev/null 2>&1 || true
  for _ in $(seq 50); do [[ -z "$(pids "$1")" ]] && return; sleep 0.2; done
  pkill -f "$(app_path "$1")/Contents/MacOS/" || true
  sleep 1
}

# Memory as Activity Monitor counts it (physical footprint), all of the app's processes together.
footprint_mb() {
  local total=0 pid kb
  for pid in $(pids "$1"); do
    kb=$(footprint "$pid" 2>/dev/null | awk '/phys_footprint:/ {v=$2; u=$3; if (u=="GB") v*=1048576; else if (u=="MB") v*=1024; print int(v); exit}')
    total=$((total + ${kb:-0}))
  done
  awk -v kb="$total" 'BEGIN {printf "%.1f", kb / 1024}'
}

# CPU seconds used by all of the app's processes.
cpu_seconds() {
  local pid
  for pid in $(pids "$1"); do ps -o cputime= -p "$pid"; done |
    awk -F'[:.]' '{s += $(NF-2) * 60 + $(NF-1) + $NF / 100} END {printf "%.2f", s}'
}

measure_app() {
  local name=$1 bundle=$2 hotkey=$3 data=$4 searchable=$5 run before after query
  echo "== $name"
  for other in "${APPS[@]}"; do IFS='|' read -r n b _ _ _ <<< "$other"; quit_app "$n" "$b"; done

  for run in $(seq "$STARTUP_RUNS"); do
    wants startup || break
    record "$name" startup_ms "$run" "$("$TIMING" startup "$(app_path "$name")" || echo NA)"
    sleep 3
    [[ $run -lt $STARTUP_RUNS ]] && quit_app "$name" "$bundle"
  done
  [[ -z "$(pids "$name")" ]] && open -g -a "$(app_path "$name")" && sleep 3

  if wants idle; then
  # Some apps (Pastille) show a window at launch: closed first, so that "at rest" means at rest.
  osascript -e "tell application \"System Events\" to key code 53" >/dev/null 2>&1 || true
  sleep "${SETTLE_SECONDS:-30}"
  record "$name" idle_memory_mb 1 "$(footprint_mb "$name")"
  before=$(cpu_seconds "$name"); sleep "${IDLE_SECONDS:-60}"; after=$(cpu_seconds "$name")
  record "$name" idle_cpu_percent 1 "$(awk -v a="$before" -v b="$after" -v s="${IDLE_SECONDS:-60}" 'BEGIN {printf "%.2f", (b - a) / s * 100}')"
  record "$name" network_connections 1 "$(lsof -nP -i -a -p "$(pids "$name" | paste -sd, -)" 2>/dev/null | tail -n +2 | wc -l | tr -d ' ')"
  fi

  # Some apps (Pastille, Clipy) show a window at launch: close it before timing the shortcut.
  osascript -e "tell application \"System Events\" to key code 53" >/dev/null 2>&1 || true; sleep 1
  for run in $(seq "$PALETTE_RUNS"); do
    wants palette || break
    record "$name" palette_ms "$run" "$("$TIMING" palette "$bundle" "$hotkey" || echo NA)"
    sleep 1
  done
  if [[ $searchable == yes ]] && wants search; then
    for query in "${SEARCHES[@]}"; do
      for run in $(seq "$SEARCH_RUNS"); do
        record "$name" "search_ms:$query" "$run" "$("$TIMING" search "$bundle" "$hotkey" "$query" || echo NA)"
        sleep 1
      done
    done
  fi
  if wants footprint; then
    record "$name" active_memory_mb 1 "$(footprint_mb "$name")"
    record "$name" disk_kb 1 "$(du -sk "$data" | cut -f1)"
    record "$name" app_kb 1 "$(du -sk "$(app_path "$name")" | cut -f1)"
  fi
  quit_app "$name" "$bundle"
}

WANTED=("$@")
for app in "${APPS[@]}"; do
  IFS='|' read -r name bundle hotkey data searchable <<< "$app"
  if [[ ${#WANTED[@]} -eq 0 || " ${WANTED[*]} " == *" $name "* ]]; then measure_app "$name" "$bundle" "$hotkey" "$data" "$searchable"; fi
done
echo "results: $OUT"
