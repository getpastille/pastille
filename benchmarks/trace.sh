#!/usr/bin/env bash
# The frames of one search, in Pastille and in CopyQ, each with its time: to see what changes on
# screen between a key and the final list, and when. Like ci.sh, for a machine nobody uses.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=benchmarks/out
mkdir -p "$OUT/downloads"
gh release download v17.0.0 --repo hluk/CopyQ --pattern 'CopyQ-17.0.0-macos-13-m1.dmg' --output "$OUT/downloads/copyq.dmg" --clobber
hdiutil attach -nobrowse -quiet -mountpoint "$OUT/downloads/copyq" "$OUT/downloads/copyq.dmg"
ditto "$OUT/downloads/copyq/CopyQ.app" /Applications/CopyQ.app && hdiutil detach -quiet "$OUT/downloads/copyq"
codesign --force --deep --sign - /Applications/CopyQ.app
APPLE_SIGNING_IDENTITY=- macos/scripts/build-app.sh >/dev/null
APP=$PWD/macos/build/Pastille.app
node benchmarks/corpus.mjs > "$OUT/corpus.jsonl"
head -1000 "$OUT/corpus.jsonl" > "$OUT/corpus-1000.jsonl"
swiftc -O -o "$OUT/copier" benchmarks/copier.swift
swiftc -O -o "$OUT/timing" benchmarks/timing.swift
open -g -a "$APP" --args --hidden
COPYQ_CLIPBOARD_MONITOR_TOLERANCE_MS=0 nohup /Applications/CopyQ.app/Contents/MacOS/CopyQ >/dev/null 2>&1 &
sleep 10
/Applications/CopyQ.app/Contents/MacOS/CopyQ config maxitems 10000 >/dev/null
/Applications/CopyQ.app/Contents/MacOS/CopyQ eval 'var c = commands(); c.push({name:"Benchmark: show history", cmd:"copyq: toggle()", isGlobalShortcut:true, globalShortcuts:["meta+alt+v"]}); setCommands(c)' || true
"$OUT/copier" "$OUT/corpus-1000.jsonl" 0.6 > "$OUT/copier.log"
sleep 5
for app in "Pastille|io.github.perloudo.pastille|shift+cmd+v" "CopyQ|io.github.hluk.CopyQ|ctrl+alt+v"; do
  IFS='|' read -r name bundle hotkey <<< "$app"
  for run in 1 2 3; do
    mkdir -p "$OUT/trace/$name-$run"
    TRACE_DIR="$OUT/trace/$name-$run" "$OUT/timing" search "$bundle" "$hotkey" 185 > "$OUT/trace/$name-$run/ms.txt" 2>&1 || true
    sleep 2
  done
done
