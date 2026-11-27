<p align="center">
  <img src="app/assets/app-icon.png" width="96" alt="Pastille icon: stacked slips of paper and one dot">
</p>

<h1 align="center">Pastille</h1>

<p align="center">
  A keyboard-first clipboard manager for macOS, with a sibling GNOME Shell extension.<br>
  It keeps a searchable history, boards of snippets and a paste stack, on your machine only.
</p>

<p align="center">
  <a href="https://github.com/perloudo/clipdeck/actions/workflows/ci.yml"><img src="https://github.com/perloudo/clipdeck/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/license-GPL--2.0--or--later-blue" alt="License: GPL-2.0-or-later">
  <img src="https://img.shields.io/badge/macOS-11%2B-lightgrey" alt="macOS 11 or later">
  <img src="https://img.shields.io/badge/GNOME-46%2B-lightgrey" alt="GNOME 46 or later">
</p>

<p align="center">
  <img src="docs/screenshot-pastille.png" width="720" alt="The Pastille palette in light and dark appearance">
</p>

Pastille was first published as Clipdeck. The repository and the GNOME extension keep that name.

## Features

### Find

The history holds text, links, code, images and files copied in the Finder. Search ignores accents,
accepts one typo per word and matches text inside images: on macOS, Apple Vision reads it, with
nothing to install; elsewhere, `tesseract` does when it is installed. Type `app:safari` to see only
what came from Safari.

Each row shows what the copy is: a colour shows its swatch, a link its domain, a set of files their
names. Three or more copies made within two minutes in the same app fold into a single row.

### Capture

`⌘⇧2` lets you select an area of the screen and copies its text. The capture lands on top of the
history with the image it was read from, and the copy you made before stays right below it. `↵`
pastes the text with its lines joined into paragraphs, `⌥↵` pastes the lines as read, and `⌘K` →
Paste the image pastes the area itself. When the area holds no text, the image is copied instead.
A bubble next to the pointer says what was copied. To copy an area as an image, use the macOS
shortcut `⌃⇧⌘4`: Pastille keeps it and reads its text. Both are in the menu bar menu. The first
capture asks for the Screen Recording permission. The shortcut can be changed in the settings; it
is never `⌘C` or a macOS capture shortcut.

### Paste

`↵` pastes into the app you were using. On the way, links lose their tracking parameters (`utm_*`,
`fbclid`, `gclid` and others), and text copied from a PDF reader is joined back into paragraphs.
Rich text keeps its HTML and RTF, and files go back to the clipboard as files. `⌥↵` pastes the
original text without any of these changes.

### Organise

`⌘T` pins a copy to a board you pick from a list, most recently used first, or to a new board.
Snippets on a board accept the templates `{{date}}`, `{{time}}`, `{{datetime}}` and `{{clipboard}}`.
`⇧↵` queues copies in the paste stack, and `⌘⇧B` pastes them one after another from any app.

### Privacy

- Copies that password managers mark as concealed or transient (the [nspasteboard.org](http://nspasteboard.org)
  types, set by password managers such as 1Password and KeePassXC) are dropped before they reach the history.
- Apps can be excluded; their copies are never recorded.
- Text that looks like a key or token (`sk-`, `ghp_`, `xox…-`, `AKIA`, `AIza`, `glpat-`, JWTs,
  private keys) is masked in the list and deleted after one hour.
- Copies expire after a period you choose: one day, one week, one month, three months or never.
  Kept (starred) copies never expire.
- Recording can be paused from the menu bar.
- Pastille makes no network requests.

## Install

### macOS 11 or later

Signed releases are not published yet. Build from source with Node.js 22, Rust and the Xcode
command line tools:

```bash
git clone https://github.com/perloudo/clipdeck && cd clipdeck
npm ci
APPLE_SIGNING_IDENTITY="<your code-signing identity>" scripts/install-macos.sh
```

The script builds `Pastille.app`, replaces any installed Pastille or Clipdeck, and registers a
LaunchAgent. Pastille then opens at login, restarts if it stops abnormally, and stays closed after
you quit it from the menu bar.

Pastille pastes by pressing `⌘V` in the app you were using, which requires the Accessibility
permission. On the first paste it explains this and opens System Settings → Privacy & Security →
Accessibility. macOS ties the permission to the app's code signature: a build signed ad hoc (without
`APPLE_SIGNING_IDENTITY`) counts as a new app after every rebuild, and the permission has to be given
again. Any stable identity works, including a self-signed code-signing certificate in your login
keychain. After you change identity, remove the old entry once:

```bash
tccutil reset Accessibility io.github.perloudo.clipdeck
```

Search inside images uses Apple Vision on macOS; nothing needs to be installed.

### GNOME Shell 46 or later (Ubuntu 24.04, Fedora 40, …)

```bash
git clone https://github.com/perloudo/clipdeck && cd clipdeck
gnome/install.sh
sudo apt install tesseract-ocr tesseract-ocr-eng   # optional: search inside images
```

Log out and back in: Wayland loads new extensions at login only.

## Usage

Open the palette with `⌘P` or by clicking the menu bar icon; right-click the icon for its menu. The
shortcut can be changed in the settings to `⇧⌘V`, `⌥⌘V` or `⌃⌘V`. While Pastille runs, `⌘P` no
longer reaches the Print command of other apps. Every opening starts on the History tab with an
empty search.

| Key | Action |
|---|---|
| `↵` / `⌘1…9` | Paste the focused / numbered copy |
| `⌥↵` | Paste the original, without formatting or tidying |
| `⇧↵` | Add to the paste stack |
| `⌘K` or `⌘/` | List every action with its shortcut |
| `⌘Y` | Show the copy in full |
| `⌘E` | Edit the copy; `⌘↵` saves and pastes |
| `⌘T` | Pin to a board, or to a new one |
| `⌘S` | Keep (a kept copy never expires) |
| `⌘C` | Copy without pasting |
| `⌘A`, `⇧↑↓`, `⌘`-click | Select all, extend the selection, pick copies one by one |
| `⌫` / `⌘Z` | Delete the selection / undo the last deletion |
| `→` / `←` | Unfold / fold a group of copies |
| `Tab` | Switch between History, Boards and Stack |
| `⌘,` | Settings |
| `Esc` | Close a sheet, then clear the selection, then close the palette |

The interface is in English or French (Settings → Language).

Two URLs open the palette from Shortcuts, Alfred or a shell script:

```bash
open "pastille://open"
open "pastille://search?q=invoice"
```

The GNOME extension opens with `Ctrl+P` and pastes the next stack item with `Super+Shift+B`:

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

## Data on disk (macOS)

| Path | Content |
|---|---|
| `~/Library/Application Support/io.github.perloudo.clipdeck/state.json` | History, boards and stack, encrypted with ChaCha20-Poly1305 |
| `~/Library/Application Support/io.github.perloudo.clipdeck/images/` | Copied images as PNG files, not encrypted |
| `~/Library/Application Support/io.github.perloudo.clipdeck/settings.json` | Settings |
| Login keychain, service `io.github.perloudo.pastille` | The 32-byte history key |
| `~/Library/LaunchAgents/io.github.perloudo.pastille.plist` | Open at login, restart after a crash |

A `state.json` written in clear by an earlier version is read once and rewritten encrypted. If the
key no longer opens the file, Pastille moves it to `state.json.unreadable` and starts an empty history.

## Architecture

| | macOS 11+ (and Linux X11) | Linux, GNOME 46+ |
|---|---|---|
| Package | Desktop app, Tauri 2 (`app/`) | GNOME Shell extension (`gnome/`) |
| Opening shortcut | `⌘P`, configurable | `Ctrl+P` |
| Paste next from the stack | `⌘⇧B` | `Super+Shift+B` |
| Starts with the session | LaunchAgent, restarted after a crash | Enabled extension |
| Capture text from the screen | `⌘⇧2`, configurable | Not available |
| OCR | Apple Vision, `tesseract` as a fallback | `tesseract` if installed |

On Wayland, ordinary apps can neither watch the clipboard nor paste into other windows; only the
compositor can, hence an extension. On macOS a native app is the only option. Both front-ends share
`core/`, which holds the history model, classification, search, templates, paste tidying and
retention, and is tested once.

```
core/     platform-independent logic (ES modules + .d.ts), shared by both front-ends
app/      Tauri 2 app: Rust (clipboard, privacy filters, paste, tray, shortcut, login item) + TypeScript UI
gnome/    GNOME Shell extension (GJS): panel menu, clipboard watcher, virtual-keyboard paste
scripts/  macOS install script
backlog/  tasks and decisions (Backlog.md)
```

## Development

```bash
npm ci
npm test                                  # core and app unit tests (node --test)
npm run e2e                               # the interface in Chromium, with the Rust side faked (Playwright)
cargo test --manifest-path app/src-tauri/Cargo.toml
npm run tauri dev --workspace app         # run the desktop app
gnome/build.sh                            # → gnome/dist/<uuid>/ and the .shell-extension.zip
```

`npm run e2e` serves `app/e2e/index.html`, where `app/e2e/fake-backend.ts` answers the Tauri
commands and emits the events of the Rust side. Run `npx playwright install chromium-headless-shell`
once beforehand.

On macOS, `cargo test` also checks the native clipboard code (refused password-manager copies,
HTML, RTF and files written back, Pastille's own copies) on a private pasteboard created for the
test: no window opens and the user's clipboard is left alone.

To try the extension without touching your session, run a nested GNOME Shell with an isolated
configuration; otherwise it rewrites your real dconf database:

```bash
gnome/build.sh
export XDG_CONFIG_HOME=$(mktemp -d) XDG_DATA_HOME=$(mktemp -d) GSETTINGS_BACKEND=keyfile
mkdir -p $XDG_DATA_HOME/gnome-shell/extensions && cp -r gnome/dist/clipdeck@perloudo.github.io $_/
dbus-run-session -- bash -c 'gsettings set org.gnome.shell enabled-extensions "[\"clipdeck@perloudo.github.io\"]";
  gnome-shell --nested --wayland'
```

Work is tracked in `backlog/` with [Backlog.md](https://github.com/MrLesk/Backlog.md):
`backlog task list --plain`.

## Roadmap

- Signed and notarised macOS releases (requires an Apple Developer ID)
- The English interface and the paste tidying rules in the GNOME extension

## License

GPL-2.0-or-later. See [LICENSE](LICENSE).
