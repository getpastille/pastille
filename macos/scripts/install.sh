#!/usr/bin/env bash
# Builds the native Pastille.app, puts it in /Applications in place of any installed Pastille (the
# Tauri app included), and lets launchd keep it running: opened at login, reopened after a crash,
# left closed after Quit. The history, settings and keychain item are the same.
# APPLE_SIGNING_IDENTITY: a stable code-signing identity, so the Accessibility permission survives updates.
set -euo pipefail
cd "$(dirname "$0")/.."

LABEL=io.github.perloudo.pastille
DOMAIN="gui/$(id -u)"
AGENTS="$HOME/Library/LaunchAgents"

if [[ -z "${APPLE_SIGNING_IDENTITY:-}" ]]; then
  echo "warning: APPLE_SIGNING_IDENTITY is not set; macOS will ask for the Accessibility permission again." >&2
fi
scripts/build-app.sh

launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
pkill -x Pastille 2>/dev/null || true
rm -rf /Applications/Pastille.app
cp -R build/Pastille.app /Applications/
/Applications/Pastille.app/Contents/MacOS/Pastille --register-login
launchctl bootstrap "$DOMAIN" "$AGENTS/$LABEL.plist"
echo "Pastille (native) installed and running ($(launchctl print "$DOMAIN/$LABEL" | awk '/^\tpid/ {print "pid " $3}'))."
