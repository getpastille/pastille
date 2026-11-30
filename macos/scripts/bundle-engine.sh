#!/usr/bin/env bash
# Bundles the palette for JavaScriptCore (engine/build.sh jsc): the script the Mac app runs.
set -euo pipefail
cd "$(dirname "$0")/../.."
exec engine/build.sh jsc "${1:-macos/build/engine.js}"
