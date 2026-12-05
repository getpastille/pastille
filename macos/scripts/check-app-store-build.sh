#!/usr/bin/env bash
# Checks a Mac App Store build of Pastille (build-app.sh --app-store): signed whole under its bundle
# identifier, sandboxed with no network entitlement, no Sparkle anywhere (App Review refuses an
# app that updates itself), macOS 13 or later for SMAppService, and its LaunchAgent inside it.
set -euo pipefail

APP="${1:?usage: $0 path/to/Pastille.app bundle-identifier}"
ID="${2:?usage: $0 path/to/Pastille.app bundle-identifier}"
fail() { echo "error: $APP $1" >&2; exit 1; }

codesign --verify --deep --strict "$APP"
# Read into variables, never piped into grep -q: see check-macos-signature.sh.
details=$(codesign -dv "$APP" 2>&1)
entitlements=$(codesign -d --entitlements - --xml "$APP" 2>/dev/null | plutil -convert json -o - -)
[[ "$(awk -F= '/^Identifier=/ {print $2}' <<<"$details")" == "$ID" ]] || fail "is not signed as $ID"
grep -q 'Info.plist=not bound' <<<"$details" && fail "does not bind its Info.plist to the signature"
grep -q '"com.apple.security.app-sandbox":true' <<<"$entitlements" || fail "is not sandboxed"
grep -Eq 'security\.network|get-task-allow|allow-dyld|disable-library-validation' <<<"$entitlements" \
  && fail "carries an entitlement it must not: $entitlements"

bundled=$(find "$APP" -iname '*sparkle*')
[[ -z "$bundled" ]] || fail "bundles Sparkle: $bundled"
libraries=$(otool -L "$APP/Contents/MacOS/Pastille")
grep -qi sparkle <<<"$libraries" && fail "loads Sparkle"

info="$APP/Contents/Info.plist"
/usr/libexec/PlistBuddy -c 'Print :SUFeedURL' "$info" >/dev/null 2>&1 && fail "has an update feed"
[[ "$(/usr/libexec/PlistBuddy -c 'Print :LSMinimumSystemVersion' "$info")" == 13.0 ]] || fail "does not ask for macOS 13"

agent="$APP/Contents/Library/LaunchAgents/$ID.plist"
[[ "$(/usr/libexec/PlistBuddy -c 'Print :Label' "$agent")" == "$ID" ]] || fail "has no LaunchAgent named $ID"
echo "$APP: Mac App Store build checked"
