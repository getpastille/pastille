#!/usr/bin/env bash
# Builds macos/build/Pastille.app (Apple silicon and Intel) and, with --dmg, Pastille_<version>.dmg.
# APPLE_SIGNING_IDENTITY: a code-signing identity; ad hoc ("-") otherwise.
# --dev: "Pastille Dev" (io.github.perloudo.pastille-dev, pastille-dev://), with its own history and
# its key in a file: it runs next to an installed Pastille and never asks for the keychain.
set -euo pipefail
DEV=false
[[ " $* " == *" --dev "* ]] && DEV=true
cd "$(dirname "$0")/.."
ROOT=..
BUILD=build
if $DEV; then ID=io.github.perloudo.pastille-dev NAME="Pastille Dev" SCHEME=pastille-dev
else ID=io.github.perloudo.pastille NAME=Pastille SCHEME=pastille; fi
APP="$BUILD/$NAME.app"
VERSION=$(node -p "require('$ROOT/app/src-tauri/tauri.conf.json').version")

scripts/bundle-engine.sh "$PWD/$BUILD/engine.js"
for arch in arm64 x86_64; do
  swift build -c release --arch "$arch" --product Pastille >/dev/null
done
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
lipo -create .build/arm64-apple-macosx/release/Pastille .build/x86_64-apple-macosx/release/Pastille \
  -output "$APP/Contents/MacOS/Pastille"
cp "$BUILD/engine.js" "$APP/Contents/Resources/"
cp "$ROOT/app/src-tauri/icons/icon.icns" "$APP/Contents/Resources/AppIcon.icns"
cp "$ROOT/app/src-tauri/icons/tray.png" "$ROOT/app/src-tauri/icons/tray-check.png" "$APP/Contents/Resources/"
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
  <key>CFBundleURLTypes</key>
  <array><dict>
    <key>CFBundleURLName</key><string>$ID</string>
    <key>CFBundleURLSchemes</key><array><string>$SCHEME</string></array>
  </dict></array>
</dict>
</plist>
PLIST
codesign --force --sign "${APPLE_SIGNING_IDENTITY:--}" --identifier "$ID" "$APP"
$DEV || "$ROOT/scripts/check-macos-signature.sh" "$APP"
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
