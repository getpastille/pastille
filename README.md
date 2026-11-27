<p align="center">
  <img src="app/assets/app-icon.png" width="96" alt="Clipdeck icon">
</p>

<h1 align="center">Clipdeck</h1>

<p align="center">
  A keyboard-first clipboard manager — history with search (even inside screenshots),
  snippet boards and a paste stack. <b>Everything stays on your machine.</b>
</p>

<p align="center">
  <a href="https://github.com/perloudo/clipdeck/actions/workflows/ci.yml"><img src="https://github.com/perloudo/clipdeck/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/license-GPL--2.0--or--later-blue" alt="License: GPL-2.0-or-later">
</p>

<p align="center">
  <img src="docs/screenshot-history.png" width="420" alt="Clipdeck history panel">
</p>

## Features

- **Clipboard history & search** — text, links, code, images and files (GNOME). Search ignores
  accents, tolerates a typo per word, and also matches **text inside images** via on-device OCR.
- **Pinboards** — keep reusable snippets; templates `{{date}}`, `{{time}}`, `{{datetime}}`,
  `{{clipboard}}` are expanded when pasted. Boards can be exported and shared as a JSON file
  (GNOME extension).
- **Paste Stack** — queue items, then paste them one after another with a single shortcut.
- **Keyboard-first** — `↑↓` + `Enter`, `Ctrl/⌘+1…9` to paste directly, `Delete`, `Tab` between tabs.

### Menu shortcuts (GNOME extension)

| Key | Action |
|---|---|
| `Enter` / `Ctrl+1…9` | Paste the focused / numbered item |
| `Ctrl+A` | Select every visible item (again to unselect) |
| `Space`, `Ctrl+click`, `Shift+↑↓` | Select items one by one / extend the selection |
| `Delete`, `Backspace`, `Ctrl+D` | Delete the selection, or the focused item |
| `Ctrl+S` / `Ctrl+T` / `Ctrl+E` | Keep (star) / pin to the active board / add to the paste stack |
| `Ctrl+C` | Copy the focused item without pasting |
| `Ctrl+Tab`, `Ctrl+PgUp/PgDn` | Switch tab |
| `Ctrl+F` | Back to search (typing a letter in the list does the same) |
| `Esc` | Clear the selection, then close the menu |
- **Private by design** — no network access at all, a pause mode, and copies from password
  managers are ignored.

## Two front-ends, one core

| | Linux (GNOME 46+) | macOS 11+ (and Linux X11) |
|---|---|---|
| Package | GNOME Shell extension (`gnome/`) | Desktop app, Tauri 2 (`app/`) |
| Open | `Ctrl+P` | `⌘P` (it takes over Print while Clipdeck runs) |
| Paste next from stack | `Super+Shift+B` | `⌘⇧B` |
| Starts with the session | yes (enabled extension) | yes (login item, can be turned off) |
| OCR | `tesseract` if installed | `tesseract` if installed (`brew install tesseract`) |

Why two? On Wayland, regular apps cannot watch the clipboard or paste into other windows; only
the compositor (GNOME Shell) can. On macOS the opposite holds: a native app is the only option.
Both share `core/` — history model, classification, fuzzy search and templates — tested once.

## Install

### GNOME extension (Ubuntu 24.04, Fedora 40+, …)

```bash
git clone https://github.com/perloudo/clipdeck && cd clipdeck
gnome/install.sh
sudo apt install tesseract-ocr tesseract-ocr-eng   # optional: search inside images
```

Log out and back in (Wayland loads new extensions at login only).

### macOS app

Build from source (signed releases are not published yet):

```bash
npm ci
APPLE_SIGNING_IDENTITY="<your code-signing identity>" npm run tauri build --workspace app
cp -R app/src-tauri/target/release/bundle/macos/Clipdeck.app /Applications/
```

On first paste, macOS asks for **Accessibility** permission (System Settings → Privacy &
Security → Accessibility) — Clipdeck needs it to send `⌘V` to the previous app.

macOS ties that permission to the app's signature. Without `APPLE_SIGNING_IDENTITY` the build is
signed ad hoc, so each rebuild looks like a new app and the permission must be granted again. Any
stable identity works, a self-signed code-signing certificate in the login keychain included. After
changing identity, clear the stale entry once: `tccutil reset Accessibility io.github.perloudo.clipdeck`.

The app lives in the menu bar only (no Dock icon). Click the icon to drop the palette down under it;
right-click for the menu. The interface is in English by default; EN / FR at the bottom switches it.

### App shortcuts (macOS)

| Key | Action |
|---|---|
| `⌘P` | Open Clipdeck, from any app |
| `↵` / `⌘1…9` | Paste the focused / numbered item |
| `⌘A` | Select every visible item (again to unselect) |
| `⇧↑↓`, `⇧`-click, `⌘`-click | Extend the selection / pick items one by one |
| `⌫`, `Delete` | Delete the selection, or the focused item (`⌫` edits the search while it has text) |
| `⌘Z` | Undo the last deletion |
| `⌘S` / `⌘T` / `⌘E` | Keep (star) / pin to the active board / add to the paste stack |
| `⌘C` | Copy the focused item without pasting |
| `Tab`, `⇧Tab` | Switch tab |
| `⌘F` | Back to search |
| `⌘/` | Show every shortcut |
| `Esc` | Clear the selection, then close |

## Development

```bash
npm ci
npm test                                  # core unit tests (node --test)
gnome/build.sh                            # → gnome/dist/<uuid>/ and the .shell-extension.zip
npm run tauri dev --workspace app         # run the desktop app
cargo test --manifest-path app/src-tauri/Cargo.toml
```

Try the extension without leaving your session — run a nested GNOME Shell with an isolated
config, otherwise it rewrites your real dconf database:

```bash
gnome/build.sh
export XDG_CONFIG_HOME=$(mktemp -d) XDG_DATA_HOME=$(mktemp -d) GSETTINGS_BACKEND=keyfile
mkdir -p $XDG_DATA_HOME/gnome-shell/extensions && cp -r gnome/dist/clipdeck@perloudo.github.io $_/
dbus-run-session -- bash -c 'gsettings set org.gnome.shell enabled-extensions "[\"clipdeck@perloudo.github.io\"]";
  gnome-shell --nested --wayland'
```

```
core/    platform-independent logic (ES modules + .d.ts), shared by both front-ends
gnome/   GNOME Shell extension (GJS): panel menu, clipboard watcher, virtual-keyboard paste
app/     Tauri 2 app: Rust (clipboard watcher, paste, tray, global shortcut, autostart) + TS UI
```

## Roadmap

- English UI and translations for the GNOME extension (the app is English by default, with French)
- macOS: OCR with Apple Vision instead of tesseract; file copies from Finder
- App: board export/import, settings window (shortcuts, history size)
- Publish on extensions.gnome.org and signed macOS releases

## License

GPL-2.0-or-later — see [LICENSE](LICENSE).
