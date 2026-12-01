#!/usr/bin/env bash
# Writes, on stdout, the appcast.xml Sparkle reads to update Pastille: one item, the release's .dmg,
# and its EdDSA signature. The private key comes on stdin (the SPARKLE_PRIVATE_KEY secret in CI).
# usage: make-appcast.sh path/to/Pastille_<version>_universal.dmg <version> < key
set -euo pipefail
DMG="${1:?usage: $0 file.dmg version < private-key}"
VERSION="${2:?usage: $0 file.dmg version < private-key}"
[[ -f "$DMG" ]] || { echo "error: $DMG not found" >&2; exit 1; }
# The .dmg is named from where the script is run; the tools from macos/.
DMG="$(cd "$(dirname "$DMG")" && pwd)/$(basename "$DMG")"
cd "$(dirname "$0")/.."
SIGN_UPDATE=.build/artifacts/sparkle/Sparkle/bin/sign_update
REPO=https://github.com/getpastille/pastille

[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "error: version '$VERSION' is not x.y.z" >&2; exit 1; }
[[ -x "$SIGN_UPDATE" ]] || { echo "error: $SIGN_UPDATE missing, run swift package resolve" >&2; exit 1; }
KEY=$(cat)
[[ -n "$KEY" ]] || { echo "error: no private key on stdin (the SPARKLE_PRIVATE_KEY secret)" >&2; exit 1; }

# sign_update prints: sparkle:edSignature="…" length="…"
ATTRS=$(printf '%s' "$KEY" | "$SIGN_UPDATE" --ed-key-file - "$DMG")
[[ "$ATTRS" == sparkle:edSignature=* ]] || { echo "error: sign_update said: $ATTRS" >&2; exit 1; }
NAME=$(basename "$DMG")

cat <<XML
<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:sparkle="http://www.andymatuschak.org/xml-namespaces/sparkle">
  <channel>
    <title>Pastille</title>
    <link>$REPO</link>
    <item>
      <title>Pastille $VERSION</title>
      <pubDate>$(LC_ALL=C date -u '+%a, %d %b %Y %H:%M:%S +0000')</pubDate>
      <sparkle:version>$VERSION</sparkle:version>
      <sparkle:shortVersionString>$VERSION</sparkle:shortVersionString>
      <sparkle:minimumSystemVersion>12.0</sparkle:minimumSystemVersion>
      <sparkle:fullReleaseNotesLink>$REPO/releases/tag/v$VERSION</sparkle:fullReleaseNotesLink>
      <enclosure url="$REPO/releases/download/v$VERSION/$NAME" type="application/octet-stream" $ATTRS/>
    </item>
  </channel>
</rss>
XML
