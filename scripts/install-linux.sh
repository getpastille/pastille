#!/usr/bin/env bash
# Builds Pastille and installs it for the current user, without root: the program in
# ~/.local/bin, its launcher and pastille:// links in ~/.local/share. Pastille then registers its
# own shortcut (GNOME) and its opening at login. `--uninstall` removes all of it but the history.
set -euo pipefail
cd "$(dirname "$0")/.."

ID=io.github.perloudo.pastille
BIN="$HOME/.local/bin/pastille"
DATA="${XDG_DATA_HOME:-$HOME/.local/share}"
CONFIG="${XDG_CONFIG_HOME:-$HOME/.config}"
DESKTOP="$DATA/applications/$ID.desktop"
ICON="$DATA/icons/hicolor/128x128/apps/$ID.png"
SHORTCUT=/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/pastille/

stop() {
  # By PID: a pattern would also match this script's own command line.
  for pid in $(pgrep -x pastille || true); do kill "$pid"; done
}

forget_shortcut() {
  command -v gsettings >/dev/null || return 0
  local list
  list="$(gsettings get org.gnome.settings-daemon.plugins.media-keys custom-keybindings 2>/dev/null)" || return 0
  gsettings reset-recursively "org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:$SHORTCUT" 2>/dev/null || true
  local rest
  rest="$(printf '%s' "$list" | sed -e "s#'$SHORTCUT'##" -e 's/, ,/,/; s/\[, /[/; s/, \]/]/; s/^@as //')"
  [[ "$rest" == "$list" ]] || gsettings set org.gnome.settings-daemon.plugins.media-keys custom-keybindings "$rest"
}

if [[ "${1:-}" == "--uninstall" ]]; then
  stop
  forget_shortcut
  rm -f "$BIN" "$DESKTOP" "$ICON" "$CONFIG/autostart/$ID.desktop"
  command -v update-desktop-database >/dev/null && update-desktop-database -q "$DATA/applications" || true
  echo "Pastille uninstalled. The history stays in $DATA/$ID; remove that folder to forget it."
  exit 0
fi

missing=()
for pkg in libwebkit2gtk-4.1-dev libayatana-appindicator3-1 libgtk-3-dev; do
  dpkg -s "$pkg" >/dev/null 2>&1 || missing+=("$pkg")
done
if (( ${#missing[@]} )); then
  echo "Missing: sudo apt install ${missing[*]}" >&2
  exit 1
fi

npm ci --silent
npm run tauri build --workspace app -- --no-bundle

stop
install -Dm755 app/src-tauri/target/release/Pastille "$BIN"
install -Dm644 app/src-tauri/icons/128x128.png "$ICON"
mkdir -p "$(dirname "$DESKTOP")"
cat > "$DESKTOP" <<DESKTOP_ENTRY
[Desktop Entry]
Type=Application
Name=Pastille
Comment=Clipboard history and boards, kept on this computer
Exec="$BIN" %u
Icon=$ID
Categories=Utility;
MimeType=x-scheme-handler/pastille;
StartupWMClass=Pastille
DESKTOP_ENTRY
update-desktop-database -q "$DATA/applications" 2>/dev/null || true
xdg-mime default "$ID.desktop" x-scheme-handler/pastille

command -v tesseract >/dev/null || \
  echo "Tip: sudo apt install tesseract-ocr tesseract-ocr-fra  (search finds images by their text)"

setsid "$BIN" --hidden >/dev/null 2>&1 < /dev/null &
echo "Pastille installed and running. Open it with Ctrl+P (change it in its settings), or from its icon in the top bar."
