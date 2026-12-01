#!/usr/bin/env bash
# The Linux extension's tests: its logic and the palette's bundle in plain GJS, then (with --shell)
# the whole extension in a throwaway headless GNOME Shell (linux/test/shell.sh).
set -euo pipefail
cd "$(dirname "$0")/../.."
dir="$(linux/build.sh)"
gjs -m linux/test/unit.test.js "$dir"
gjs -m linux/test/engine.test.js "$dir/engine.js"
gjs -m linux/test/history.test.js "$dir/engine.js"
gjs -m linux/test/budget.test.js "$dir/engine.js"
if [[ "${1:-}" == --shell ]]; then linux/test/shell.sh; fi
