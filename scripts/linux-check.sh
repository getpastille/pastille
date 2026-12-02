#!/usr/bin/env bash
# The GNOME extension's tests, run on this machine in Ubuntu 24.04 (Docker; OrbStack on a Mac), as
# the CI's linux job runs them. The repository is copied into the container, so its node_modules
# and builds never replace this machine's.
#   scripts/linux-check.sh            the extension's logic and the palette's bundle, in GJS
#   scripts/linux-check.sh --shell    and the whole extension in a headless GNOME Shell
#   BENCH=1 scripts/linux-check.sh --shell    the shell's measurements instead (linux/test/shell.sh)
#   OPENING_GUARD_MAIN=<main's checkout> scripts/linux-check.sh --shell    only the opening guard of
#       benchmarks/: main's extension and this one, each timed in shells of their own, turn and turn about
set -euo pipefail
cd "$(dirname "$0")/.."
IMAGE=pastille-linux-check
command -v docker >/dev/null || { echo "error: needs Docker (on a Mac: OrbStack or Docker Desktop)" >&2; exit 1; }
docker build -q -t "$IMAGE" -f linux/test/Dockerfile linux/test >/dev/null
guard=()
[[ -n "${OPENING_GUARD_MAIN:-}" ]] && guard=(-v "$OPENING_GUARD_MAIN:/main:ro" -e OPENING_GUARD=1
    -e OPENING_GUARD_ROUNDS="${OPENING_GUARD_ROUNDS:-}" -e OPENING_GUARD_SLOW_MS="${OPENING_GUARD_SLOW_MS:-}")
# The system bus GNOME Shell reaches (accounts, power) is started as root; the tests run as a user.
docker run --rm -v "$PWD:/src:ro" ${guard[@]+"${guard[@]}"} -e ARG="${1:-}" -e BENCH="${BENCH:-}" "$IMAGE" bash -c '
    set -euo pipefail
    mkdir -p /run/dbus && dbus-daemon --system --fork
    runuser -u tester -- bash -c "
        set -euo pipefail
        cd /home/tester
        copy() { rsync -a --exclude node_modules --exclude .build --exclude linux/build --exclude macos/build \
            --exclude benchmarks/out \"\$1\" \"\$2\"; }
        if [[ -n \"${OPENING_GUARD:-}\" ]]; then
            copy /main/ main/
            (cd main && npm ci --no-audit --no-fund --loglevel=error && linux/build.sh >/dev/null)
        fi
        copy /src/ work/
        cd work
        npm ci --no-audit --no-fund --loglevel=error
        if [[ -z \"${OPENING_GUARD:-}\" ]]; then linux/test/run.sh $ARG; exit; fi
        # The opening guard: a shell of its own for each turn, the pull request and main turn and turn about.
        for round in \$(seq ${OPENING_GUARD_ROUNDS:-5}); do
            first=pr; second=main; (( round % 2 )) || { first=main; second=pr; }
            for side in \$first \$second; do
                if [[ \$side == pr ]]; then
                    OPENING_GUARD_SIDE=pr OPENING_GUARD_DELAY_MS=${OPENING_GUARD_SLOW_MS:-0} linux/test/shell.sh 2>/dev/null |
                        grep -E \"^(opening-guard|not ok)\"
                else
                    OPENING_GUARD_SIDE=main OPENING_GUARD_BUILD=/home/tester/main/linux/build/pastille@perloudo.github.io \\
                        linux/test/shell.sh 2>/dev/null | grep -E \"^(opening-guard|not ok)\"
                fi
            done
        done
    "
'
