#!/usr/bin/env bash
# The whole benchmark on a fresh macOS machine nobody uses (GitHub's macOS runner): installs the
# competitors, builds Pastille from this commit, gives every app the same 1,000 copies, measures,
# and leaves the raw results in benchmarks/out/. The machine must grant the shell Accessibility and
# Screen Recording, as GitHub's runner does; never run it on a Mac a person is using.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$PWD
OUT_DIR=benchmarks/out
mkdir -p "$OUT_DIR" "$OUT_DIR/downloads"
log() { echo "::group::$*"; }
end() { echo "::endgroup::"; }

log "Competitors"
brew install --cask maccy clipy >/dev/null
COPYQ_DMG="$OUT_DIR/downloads/copyq.dmg"
gh release download v17.0.0 --repo hluk/CopyQ --pattern 'CopyQ-17.0.0-macos-13-m1.dmg' --output "$COPYQ_DMG" --clobber
hdiutil attach -nobrowse -quiet -mountpoint "$OUT_DIR/downloads/copyq" "$COPYQ_DMG"
ditto "$OUT_DIR/downloads/copyq/CopyQ.app" /Applications/CopyQ.app
hdiutil detach -quiet "$OUT_DIR/downloads/copyq"
# CopyQ's official build ships with a broken signature on macOS (Homebrew disabled its cask).
codesign --force --deep --sign - /Applications/CopyQ.app
for app in Maccy Clipy CopyQ; do xattr -dr com.apple.quarantine "/Applications/$app.app" 2>/dev/null || true; done
defaults write org.p0deje.Maccy historySize -int 10000
defaults write com.clipy-app.Clipy kCPYPrefMaxHistorySizeKey -int 10000
end

log "Pastille, built from this commit"
APPLE_SIGNING_IDENTITY=- macos/scripts/build-app.sh >/dev/null
export PASTILLE_APP="$ROOT/macos/build/Pastille.app"
end

log "Tools and corpus"
node benchmarks/corpus.mjs > "$OUT_DIR/corpus.jsonl"
head -1000 "$OUT_DIR/corpus.jsonl" > "$OUT_DIR/corpus-1000.jsonl"
swiftc -O -o "$OUT_DIR/copier" benchmarks/copier.swift
swiftc -O -o "$OUT_DIR/timing" benchmarks/timing.swift
end

log "The same 1,000 copies for every app"
open -g -a "$PASTILLE_APP" --args --hidden
open -g -a /Applications/Maccy.app
open -g -a /Applications/Clipy.app
COPYQ_CLIPBOARD_MONITOR_TOLERANCE_MS=0 nohup /Applications/CopyQ.app/Contents/MacOS/CopyQ >/dev/null 2>&1 &
sleep 10
/Applications/CopyQ.app/Contents/MacOS/CopyQ config maxitems 10000 >/dev/null
python3 - "$HOME/.config/copyq/copyq-commands.ini" <<'PY'
import os, re, sys
path = sys.argv[1]
text = open(path).read() if os.path.exists(path) else "[Commands]\nsize=0\n"
count = int(re.search(r"^size=(\d+)", text, re.M).group(1)) + 1
block = (f"{count}\\Command=copyq: toggle()\n{count}\\GlobalShortcut=meta+alt+v\n"
         f"{count}\\IsGlobalShortcut=true\n{count}\\Name=Benchmark: show history\nsize={count}")
open(path, "w").write(re.sub(r"^size=\d+", lambda _: block, text, flags=re.M))
PY
/Applications/CopyQ.app/Contents/MacOS/CopyQ exit >/dev/null 2>&1 || true
sleep 2
COPYQ_CLIPBOARD_MONITOR_TOLERANCE_MS=0 nohup /Applications/CopyQ.app/Contents/MacOS/CopyQ >/dev/null 2>&1 &
sleep 6
"$OUT_DIR/copier" "$OUT_DIR/corpus-1000.jsonl" 0.6 > "$OUT_DIR/copier.log"
sleep 5
echo "copies held: Maccy $(sqlite3 "$HOME/Library/Containers/org.p0deje.Maccy/Data/Library/Application Support/Maccy/Storage.sqlite" 'select count(*) from ZHISTORYITEM;' 2>/dev/null || echo ?)," \
  "Clipy $(sqlite3 "$HOME/Library/Application Support/com.clipy-app.Clipy/sqlite.db" 'select count(*) from pasteboardHistories;' 2>/dev/null || echo ?)," \
  "CopyQ $(/Applications/CopyQ.app/Contents/MacOS/CopyQ count 2>/dev/null || echo ?)" | tee "$OUT_DIR/copies-held.txt"
end

log "Privacy"
benchmarks/privacy.sh
end

log "Measures"
benchmarks/measure.sh
end

log "Trace: the frames of one search, Pastille and CopyQ"
for app in "Pastille|io.github.perloudo.pastille|shift+cmd+v|$PASTILLE_APP" "CopyQ|io.github.hluk.CopyQ|ctrl+alt+v|/Applications/CopyQ.app"; do
  IFS='|' read -r name bundle hotkey path <<< "$app"
  for other in io.github.perloudo.pastille io.github.hluk.CopyQ; do osascript -e "tell application id \"$other\" to quit" >/dev/null 2>&1 || true; done
  sleep 3
  open -g -a "$path"; sleep 8
  osascript -e 'tell application "System Events" to key code 53' >/dev/null 2>&1 || true; sleep 2
  mkdir -p "$OUT_DIR/trace/$name"
  TRACE_DIR="$OUT_DIR/trace/$name" "$OUT_DIR/timing" search "$bundle" "$hotkey" 185 > "$OUT_DIR/trace/$name/ms.txt" || true
done
end

sw_vers > "$OUT_DIR/machine.txt"
sysctl -n machdep.cpu.brand_string hw.ncpu hw.memsize >> "$OUT_DIR/machine.txt"
echo "results in $OUT_DIR"
