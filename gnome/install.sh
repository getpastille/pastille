#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
# Installe Clipdeck pour l'utilisateur courant et l'active à la prochaine ouverture de session.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
BUILT="$("$HERE/build.sh")"
UUID="$(basename "$BUILT")"
EXT_DIR="$HOME/.local/share/gnome-shell/extensions"

rm -rf "${EXT_DIR:?}/$UUID"
mkdir -p "$EXT_DIR"
cp -r "$BUILT" "$EXT_DIR/$UUID"
echo "Installed to $EXT_DIR/$UUID"

command -v tesseract >/dev/null || \
  echo "Tip: sudo apt install tesseract-ocr tesseract-ocr-eng  (search inside images)"

if gnome-extensions enable "$UUID" 2>/dev/null; then
  echo "Enabled."
  exit 0
fi

# Wayland : le shell en cours ne voit pas les nouvelles extensions ; on l'inscrit pour la prochaine session.
python3 - "$UUID" <<'PY'
import ast, subprocess, sys
uuid = sys.argv[1]
get = lambda: ast.literal_eval(subprocess.check_output(
    ["gsettings", "get", "org.gnome.shell", "enabled-extensions"], text=True).replace("@as ", ""))
cur = get()
if uuid not in cur:
    cur.append(uuid)
subprocess.check_call(["gsettings", "set", "org.gnome.shell", "enabled-extensions", str(cur)])
PY
if [ "$(gsettings get org.gnome.shell disable-user-extensions)" = "true" ]; then
  echo "Note: user extensions are disabled. Run: gsettings set org.gnome.shell disable-user-extensions false"
fi
echo "Registered. Log out and back in to load it (Wayland cannot load new extensions live)."
