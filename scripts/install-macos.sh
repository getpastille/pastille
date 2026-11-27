#!/usr/bin/env bash
# Builds Pastille, replaces the installed app (and the older Clipdeck), and lets launchd keep it
# running: opened at login, reopened after a crash, left closed after Quit.
# APPLE_SIGNING_IDENTITY: a stable code-signing identity, so the Accessibility permission survives updates.
set -euo pipefail
cd "$(dirname "$0")/.."

LABEL=io.github.perloudo.pastille
DOMAIN="gui/$(id -u)"
AGENTS="$HOME/Library/LaunchAgents"
BUILT=app/src-tauri/target/release/bundle/macos/Pastille.app

if [[ -z "${APPLE_SIGNING_IDENTITY:-}" ]]; then
  echo "warning: APPLE_SIGNING_IDENTITY is not set; macOS will ask for the Accessibility permission again." >&2
fi
npm run tauri build --workspace app -- --bundles app

launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
launchctl bootout "$DOMAIN/Clipdeck" 2>/dev/null || true
pkill -x Pastille 2>/dev/null || true
pkill -x clipdeck 2>/dev/null || true
rm -rf /Applications/Pastille.app /Applications/Clipdeck.app "$AGENTS/Clipdeck.plist"

cp -R "$BUILT" /Applications/
/Applications/Pastille.app/Contents/MacOS/Pastille --register-login
launchctl bootstrap "$DOMAIN" "$AGENTS/$LABEL.plist"
echo "Pastille installed and running ($(launchctl print "$DOMAIN/$LABEL" | awk '/^\tpid/ {print "pid " $3}'))."
