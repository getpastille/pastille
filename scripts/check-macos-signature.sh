#!/usr/bin/env bash
# Checks that a built Pastille.app is signed as a whole bundle, under its bundle identifier, with
# the hardened runtime.
# macOS ties the Accessibility permission to that identity: a binary signed only by the linker
# (identifier = the binary's name, Info.plist not bound) is never trusted, even after the box is ticked.
set -euo pipefail

APP="${1:?usage: $0 path/to/Pastille.app}"
EXPECTED=io.github.perloudo.pastille

codesign --verify --deep --strict "$APP"
# Each output is read once into a variable and searched there: grep -q on a pipe stops at the first
# match, codesign then dies of SIGPIPE (141), and pipefail turns a found match into a failure.
details=$(codesign -dv "$APP" 2>&1)
entitlements=$(codesign -d --entitlements - "$APP" 2>/dev/null)
identifier=$(awk -F= '/^Identifier=/ {print $2}' <<<"$details")
if [[ "$identifier" != "$EXPECTED" ]]; then
  echo "error: $APP is signed as '$identifier', expected '$EXPECTED'" >&2
  exit 1
fi
if grep -q 'Info.plist=not bound' <<<"$details"; then
  echo "error: $APP does not bind its Info.plist to the signature" >&2
  exit 1
fi
# The hardened runtime: without it, a program of the same user can load its own code into Pastille
# (DYLD_INSERT_LIBRARIES) and read the history key the keychain hands Pastille without asking.
if ! grep -Eq '^CodeDirectory .*flags=0x[0-9a-f]*\(.*runtime.*\)' <<<"$details"; then
  echo "error: $APP is not signed with the hardened runtime (codesign --options runtime)" >&2
  exit 1
fi
if grep -Eq 'allow-dyld-environment-variables|allow-unsigned-executable-memory|get-task-allow' <<<"$entitlements"; then
  echo "error: $APP carries an entitlement that lets other code in" >&2
  exit 1
fi
# Library validation off only for an app signed without an Apple team: it would otherwise refuse
# the app's own Sparkle and kill it at launch. With a team, it stays on.
team=$(awk -F= '/^TeamIdentifier=/ {print $2}' <<<"$details")
if grep -q 'disable-library-validation' <<<"$entitlements" && [[ "$team" != "not set" ]]; then
  echo "error: $APP turns library validation off although it is signed by team $team" >&2
  exit 1
fi
echo "$APP: signed as $identifier, hardened runtime${team:+, team $team}"
