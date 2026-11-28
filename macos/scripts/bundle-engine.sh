#!/usr/bin/env bash
# Bundles the palette's logic (app/src/engine.ts and the shared core) into one script that
# JavaScriptCore runs: an IIFE that sets globalThis.PastilleEngine.
set -euo pipefail
cd "$(dirname "$0")/../.."
OUT="${1:-macos/build/engine.js}"
mkdir -p "$(dirname "$OUT")"
npx esbuild macos/js/entry.js --bundle --format=iife --global-name=PastilleEngine \
  --target=safari15 --log-level=warning --outfile="$OUT"
