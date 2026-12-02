#!/usr/bin/env bash
# The Linux extension's tests: its logic and the palette's bundle in plain GJS, then (with --shell)
# the whole extension in a throwaway headless GNOME Shell (linux/test/shell.sh).
# The GJS tests run under strace: a connection to another machine (an IPv4 or IPv6 address) from
# anything they run fails the tests, as the Mac's tests run under macos/scripts/no-network.sb.
set -euo pipefail
cd "$(dirname "$0")/../.."
command -v strace >/dev/null || { echo "error: needs strace (sudo apt install strace)" >&2; exit 1; }
dir="$(linux/build.sh)"
calls="$(mktemp)"
trap 'rm -f "$calls"' EXIT
offline() {
    strace -f -qq -e trace=connect,sendto,sendmsg -e signal=none -o "$calls" "$@"
    if grep -E 'AF_INET6?\b' "$calls"; then
        echo "not ok - $* reached the network" >&2
        exit 1
    fi
}
offline gjs -m linux/test/unit.test.js "$dir"
offline gjs -m linux/test/engine.test.js "$dir/engine.js"
offline gjs -m linux/test/history.test.js "$dir/engine.js"
offline gjs -m linux/test/budget.test.js "$dir/engine.js"
if [[ "${1:-}" == --shell ]]; then linux/test/shell.sh; fi
