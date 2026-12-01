#!/usr/bin/env bash
# Checks that a built Pastille.app is signed as a whole bundle, under its bundle identifier, with
# the hardened runtime.
# macOS ties the Accessibility permission to that identity: a binary signed only by the linker
# (identifier = the binary's name, Info.plist not bound) is never trusted, even after the box is ticked.
set -euo pipefail

APP="${1:?usage: $0 path/to/Pastille.app}"
EXPECTED=io.github.perloudo.pastille

codesign --verify --deep --strict "$APP"
identifier=$(codesign -dv "$APP" 2>&1 | awk -F= '/^Identifier=/ {print $2}')
if [[ "$identifier" != "$EXPECTED" ]]; then
  echo "error: $APP is signed as '$identifier', expected '$EXPECTED'" >&2
  exit 1
fi
if codesign -dv "$APP" 2>&1 | grep -q 'Info.plist=not bound'; then
  echo "error: $APP does not bind its Info.plist to the signature" >&2
  exit 1
fi
# The hardened runtime: without it, a program of the same user can load its own code into Pastille
# (DYLD_INSERT_LIBRARIES) and read the history key the keychain hands Pastille without asking.
if ! codesign -dv "$APP" 2>&1 | grep -Eq '^CodeDirectory .*flags=0x[0-9a-f]*\(.*runtime.*\)'; then
  echo "error: $APP is not signed with the hardened runtime (codesign --options runtime)" >&2
  exit 1
fi
if codesign -d --entitlements - "$APP" 2>/dev/null | grep -Eq 'disable-library-validation|allow-dyld-environment-variables|allow-unsigned-executable-memory|get-task-allow'; then
  echo "error: $APP carries an entitlement that lets other code in" >&2
  exit 1
fi
echo "$APP: signed as $identifier, hardened runtime"
