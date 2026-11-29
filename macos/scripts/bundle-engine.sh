#!/usr/bin/env bash
# Bundles the palette (app/src/host.ts: the web palette's controller, without a screen) and the
# shared core into one script that JavaScriptCore runs; it sets globalThis.PastilleBundle.
set -euo pipefail
cd "$(dirname "$0")/../.."
OUT="${1:-macos/build/engine.js}"
mkdir -p "$(dirname "$OUT")"
npx esbuild macos/js/entry.js --bundle --format=iife --global-name=PastilleBundle \
  --alias:@tauri-apps/api/core=./macos/js/tauri-core.js --alias:@tauri-apps/api/event=./macos/js/tauri-event.js \
  --target=safari15 --log-level=warning --outfile="$OUT"
