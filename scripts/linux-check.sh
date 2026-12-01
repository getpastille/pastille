#!/usr/bin/env bash
# The GNOME extension's tests, run on this machine in Ubuntu 24.04 (Docker; OrbStack on a Mac), as
# the CI's linux job runs them. The repository is copied into the container, so its node_modules
# and builds never replace this machine's.
#   scripts/linux-check.sh            the extension's logic and the palette's bundle, in GJS
#   scripts/linux-check.sh --shell    and the whole extension in a headless GNOME Shell
#   BENCH=1 scripts/linux-check.sh --shell    the shell's measurements instead (linux/test/shell.sh)
set -euo pipefail
cd "$(dirname "$0")/.."
IMAGE=pastille-linux-check
command -v docker >/dev/null || { echo "error: needs Docker (on a Mac: OrbStack or Docker Desktop)" >&2; exit 1; }
docker build -q -t "$IMAGE" -f linux/test/Dockerfile linux/test >/dev/null
# The system bus GNOME Shell reaches (accounts, power) is started as root; the tests run as a user.
docker run --rm -v "$PWD:/src:ro" -e ARG="${1:-}" -e BENCH="${BENCH:-}" "$IMAGE" bash -c '
    set -euo pipefail
    mkdir -p /run/dbus && dbus-daemon --system --fork
    runuser -u tester -- bash -c "
        set -euo pipefail
        cd /home/tester
        rsync -a --exclude node_modules --exclude .build --exclude linux/build --exclude macos/build \
            --exclude benchmarks/out /src/ work/
        cd work
        npm ci --no-audit --no-fund --loglevel=error
        linux/test/run.sh $ARG
    "
'
