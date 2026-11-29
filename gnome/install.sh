#!/usr/bin/env bash
# SPDX-License-Identifier: MIT
# Installe Pastille pour l'utilisateur courant et l'active à la prochaine ouverture de session.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
BUILT="$("$HERE/build.sh")"
UUID="$(basename "$BUILT")"
EXT_DIR="$HOME/.local/share/gnome-shell/extensions"

# Pastille s'appelait d'abord Clipdeck : ses raccourcis passent au nouveau nom, l'ancienne extension s'en va.
OLD_UUID=clipdeck@perloudo.github.io
if [ -d "$EXT_DIR/$OLD_UUID" ]; then
  gnome-extensions disable "$OLD_UUID" 2>/dev/null || true
  if command -v dconf >/dev/null && [ -z "$(dconf dump /org/gnome/shell/extensions/pastille/)" ]; then
    dconf dump /org/gnome/shell/extensions/clipdeck/ | dconf load /org/gnome/shell/extensions/pastille/
  fi
  rm -rf "${EXT_DIR:?}/$OLD_UUID"
  python3 - "$OLD_UUID" <<'PY'
import ast, subprocess, sys
old = sys.argv[1]
cur = ast.literal_eval(subprocess.check_output(
    ["gsettings", "get", "org.gnome.shell", "enabled-extensions"], text=True).replace("@as ", ""))
if old in cur:
    subprocess.check_call(["gsettings", "set", "org.gnome.shell", "enabled-extensions", str([u for u in cur if u != old])])
PY
  echo "Replaced the older Clipdeck extension; its history and shortcuts carry over."
fi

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
