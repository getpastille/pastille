#!/usr/bin/env bash
# Builds macos/build/Pastille.app (Apple silicon and Intel) and, with --dmg, Pastille_<version>.dmg.
# APPLE_SIGNING_IDENTITY: a code-signing identity. Required for Pastille itself: an ad hoc signature
# changes at every build, and macOS then asks for the keychain and Accessibility again. --dev may
# go without it (ad hoc), since Pastille Dev keeps its key in a file.
# --dev: "Pastille Dev" (io.github.perloudo.pastille-dev, pastille-dev://), with its own history and
# its key in a file: it runs next to an installed Pastille and never asks for the keychain.
# --bench: "Pastille Bench" (io.github.perloudo.pastille-bench), the released app (with its updates)
# but with its own history, its key in a file and its own pasteboard: benchmarks/pastille.sh
# measures it beside the installed Pastille without touching it or the person's clipboard.
set -euo pipefail
DEV=false
[[ " $* " == *" --dev "* ]] && DEV=true
BENCH=false
[[ " $* " == *" --bench "* ]] && BENCH=true
cd "$(dirname "$0")/.."
ROOT=..
BUILD=build
if $DEV; then ID=io.github.perloudo.pastille-dev NAME="Pastille Dev" SCHEME=pastille-dev
elif $BENCH; then ID=io.github.perloudo.pastille-bench NAME="Pastille Bench" SCHEME=pastille-bench
else ID=io.github.perloudo.pastille NAME=Pastille SCHEME=pastille; fi
APP="$BUILD/$NAME.app"
if ! $DEV && ! $BENCH && [[ -z "${APPLE_SIGNING_IDENTITY:-}" ]]; then
  echo "error: set APPLE_SIGNING_IDENTITY to a stable code-signing identity, or build Pastille Dev with --dev." >&2
  echo "       An ad hoc Pastille changes identity at every build: macOS asks for the keychain again." >&2
  exit 1
fi
VERSION=$(node -p "require('$ROOT/package.json').version")
# Updates (Sparkle): the latest release's feed, and the key its archives are signed with.
FEED=https://github.com/getpastille/pastille/releases/latest/download/appcast.xml
ED_KEY=$(cat scripts/sparkle-public-key.txt)
SPARKLE=.build/artifacts/sparkle/Sparkle/Sparkle.xcframework/macos-arm64_x86_64/Sparkle.framework

scripts/bundle-engine.sh "$PWD/$BUILD/engine.js"
# ARCHS: the architectures built, both by default; one is enough for a check on this Mac.
for arch in ${ARCHS:-arm64 x86_64}; do
  swift build -c release --arch "$arch" --product Pastille \
    -Xlinker -rpath -Xlinker @executable_path/../Frameworks >/dev/null
done
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" "$APP/Contents/Frameworks"
lipo -create $(for arch in ${ARCHS:-arm64 x86_64}; do echo ".build/$arch-apple-macosx/release/Pastille"; done) \
  -output "$APP/Contents/MacOS/Pastille"
cp "$BUILD/engine.js" "$APP/Contents/Resources/"
# The framework's macOS slice is already universal; ditto keeps its symbolic links.
ditto "$SPARKLE" "$APP/Contents/Frameworks/Sparkle.framework"
cp Resources/AppIcon.icns Resources/tray.png Resources/tray-check.png "$APP/Contents/Resources/"
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleIdentifier</key><string>$ID</string>
  <key>CFBundleName</key><string>$NAME</string>
  <key>CFBundleDisplayName</key><string>$NAME</string>
  <key>CFBundleExecutable</key><string>Pastille</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundleVersion</key><string>$VERSION</string>
  <key>LSMinimumSystemVersion</key><string>12.0</string>
  <key>LSUIElement</key><true/>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSHumanReadableCopyright</key><string>MIT License</string>
$($DEV || printf '  <key>SUFeedURL</key><string>%s</string>\n  <key>SUPublicEDKey</key><string>%s</string>' "$FEED" "$ED_KEY")
  <key>CFBundleURLTypes</key>
  <array><dict>
    <key>CFBundleURLName</key><string>$ID</string>
    <key>CFBundleURLSchemes</key><array><string>$SCHEME</string></array>
  </dict></array>
</dict>
</plist>
PLIST
# Inside out: Sparkle's helpers, its framework, then the app under its bundle identifier.
# Pastille itself runs with the hardened runtime, so no other program of the user can load code into
# it and read the history key. Pastille Dev stays ad hoc without it: an ad hoc signature has no team,
# and the runtime's library validation would refuse Sparkle.
SIGN=(codesign --force --sign "${APPLE_SIGNING_IDENTITY:--}")
$DEV || SIGN+=(--options runtime)
FW="$APP/Contents/Frameworks/Sparkle.framework/Versions/B"
for part in "$FW/XPCServices/Installer.xpc" "$FW/Autoupdate" "$FW/Updater.app"; do
  "${SIGN[@]}" "$part"
done
"${SIGN[@]}" --preserve-metadata=entitlements "$FW/XPCServices/Downloader.xpc"
"${SIGN[@]}" "$APP/Contents/Frameworks/Sparkle.framework"
# Library validation loads only libraries signed by the app's own Apple team. Signed by an identity
# without a team (a self-signed certificate), Sparkle would be refused and Pastille killed at launch:
# library validation is then turned off, and the runtime still refuses DYLD_* injection.
ENTITLEMENTS=Pastille.entitlements
# (codesign's output read into a variable: grep -q on a pipe kills codesign with SIGPIPE under pipefail.)
SPARKLE_SIGNATURE=$(codesign -dv "$APP/Contents/Frameworks/Sparkle.framework" 2>&1)
if ! $DEV && grep -q '^TeamIdentifier=not set' <<<"$SPARKLE_SIGNATURE"; then
  ENTITLEMENTS="$BUILD/Pastille-no-team.entitlements"
  cp Pastille.entitlements "$ENTITLEMENTS"
  /usr/libexec/PlistBuddy -c "Add :com.apple.security.cs.disable-library-validation bool true" "$ENTITLEMENTS"
fi
if $DEV; then "${SIGN[@]}" --identifier "$ID" "$APP"
else "${SIGN[@]}" --entitlements "$ENTITLEMENTS" --identifier "$ID" "$APP"; fi
$DEV || $BENCH || "$ROOT/scripts/check-macos-signature.sh" "$APP"
echo "$APP ($VERSION, $(lipo -archs "$APP/Contents/MacOS/Pastille"))"

if [[ " $* " == *" --dmg "* ]]; then
  STAGE=$BUILD/dmg
  rm -rf "$STAGE" && mkdir -p "$STAGE"
  cp -R "$APP" "$STAGE/" && ln -s /Applications "$STAGE/Applications"
  DMG="$BUILD/Pastille_${VERSION}_universal.dmg"
  rm -f "$DMG"
  hdiutil create -volname Pastille -srcfolder "$STAGE" -format UDZO "$DMG" >/dev/null
  echo "$DMG"
fi
