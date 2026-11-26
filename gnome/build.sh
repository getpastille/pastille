#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Assemble l'extension dans dist/<uuid>/ (sources GNOME + cœur partagé) et le zip publiable.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
UUID="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["uuid"])' "$HERE/src/metadata.json")"
OUT="$HERE/dist/$UUID"

rm -rf "$HERE/dist"
mkdir -p "$OUT/lib/core"
cp -r "$HERE/src/." "$OUT/"
cp "$HERE/../core/src/"*.js "$OUT/lib/core/"  # les .d.ts restent hors de l'extension
cp "$HERE/../LICENSE" "$OUT/"
glib-compile-schemas --strict "$OUT/schemas"

( cd "$OUT" && zip -qr "$HERE/dist/$UUID.shell-extension.zip" . -x 'schemas/gschemas.compiled' )
echo "$OUT"
