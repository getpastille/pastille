<p align="center">
  <img src="app/assets/app-icon.png" width="96" alt="Pastille icon: stacked slips of paper and one dot">
</p>

<h1 align="center">Pastille</h1>

<p align="center">
  A keyboard-first clipboard manager for macOS, with a sibling GNOME Shell extension.<br>
  It keeps a searchable history and boards of snippets, on your machine only.
</p>

<p align="center">
  <a href="https://github.com/perloudo/pastille/actions/workflows/ci.yml"><img src="https://github.com/perloudo/pastille/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="License: MIT">
  <img src="https://img.shields.io/badge/macOS-11%2B-lightgrey" alt="macOS 11 or later">
  <img src="https://img.shields.io/badge/GNOME-46%2B-lightgrey" alt="GNOME 46 or later">
</p>

<p align="center">
  <img src="docs/screenshot-pastille.png" width="720" alt="The Pastille palette in light and dark appearance">
</p>

Pastille was first published as Clipdeck. The GNOME extension keeps that name.

## Features

### Find

The history holds text, links, code, images and files copied in the Finder. Search ignores accents,
accepts one typo per word and matches text inside screenshots when `tesseract` is installed. A search
lists the copies you paste most, and most lately, first.

One grammar filters every search, and each filter shows as a pastille under the field (click it to
remove it):

| Filter | Keeps |
|---|---|
| `app:safari` | what came from Safari |
| `type:link`, `type:image`, `type:code`, `type:file`, `type:colour` (or `lien`, `fichier`, `couleur`…) | one kind of copy |
| `today`, `yesterday`, `monday`… (or `aujourd'hui`, `hier`, `lundi`…) | what was copied that day |
| `"hier soir"` | words in quotes are searched as they are |

Each row shows what the copy is and where it was made: a colour shows its swatch, a link its domain,
a set of files their names, and the window or web page it came from (the page is recorded by Chrome,
Arc, Edge and Brave; the window title needs the Accessibility permission). `⌘O` opens that page, or
the app. The same text copied again stays one row that counts its copies. Three or more copies made
within two minutes in the same app fold into a single row.

### Paste

`↵` pastes into the app you were using. On the way, links lose their tracking parameters (`utm_*`,
`fbclid`, `gclid` and others), and text copied from a PDF reader is joined back into paragraphs.
Rich text keeps its HTML and RTF, and files go back to the clipboard as files. `⌥↵` pastes the
original text without any of these changes.

Select several copies (`⇧↓`, `⌘A` or `⌘`-click) and `↵` pastes them as one block, one per line;
`⌘K` also offers them joined by commas or spaces. On an image whose text was read, `⌘K` pastes
that text.

### Organise

`⌘T` pins a copy to a board you pick from a list, most recently used first, or to a new board.
On Boards, `←` and `→` move between boards; `⌘K` → *Go to a board…* opens one by its name.
Snippets on a board accept the templates `{{date}}`, `{{time}}`, `{{datetime}}` and `{{clipboard}}`.

A search can be kept as a board: type it, then `⌘K` → *Save this search as a board*. That board
holds nothing of its own; it shows what the search finds in the history, so new copies arrive in it
by themselves (`app:figma type:colour` collects every colour copied in Figma).

`⌫` deletes, and `⌘Z` brings back the deletions of the session one by one. From `⌘K`, a copy can
also take with it everything copied in the same app, or on the same day; kept copies stay.

### Privacy

- Copies that password managers mark as concealed or transient (the [nspasteboard.org](http://nspasteboard.org)
  types, set by password managers such as 1Password and KeePassXC) are dropped before they reach the history.
- Apps can be excluded; their copies are never recorded.
- Text that looks like a key or token (`sk-`, `ghp_`, `xox…-`, `AKIA`, `AIza`, `glpat-`, JWTs,
  private keys), or like an IBAN, a payment card number or a French social security number (each
  recognised by its check digits), is masked in the list and deleted after one hour.
- A one-time code (six digits on their own, as `482 913`) is forgotten once pasted, or two minutes
  after it was copied.
- Copies expire after a period you choose: one day, one week, one month, three months or never.
  Kept (starred) copies never expire.
- Recording can be paused for 5 minutes, an hour or until tomorrow from `⌘K` (an hour from the
  menu bar). It starts again by itself.
- Pastille makes no network requests.

## Install

### macOS 11 or later

Signed releases are not published yet. Build from source with Node.js 22, Rust and the Xcode
command line tools:

```bash
git clone https://github.com/perloudo/pastille && cd pastille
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

For search inside images, install tesseract: `brew install tesseract`.

### GNOME Shell 46 or later (Ubuntu 24.04, Fedora 40, …)

```bash
git clone https://github.com/perloudo/pastille && cd pastille
gnome/install.sh
sudo apt install tesseract-ocr tesseract-ocr-eng   # optional: search inside images
```

Log out and back in: Wayland loads new extensions at login only.

## Usage

Open the palette with `⇧⌘V` or by clicking the menu bar icon; right-click the icon for its menu.
The shortcut can be changed in the settings to `⌘P`, `⌥⌘V` or `⌃⌘V`. Every opening starts on the
History tab with an empty search. Drag the palette's edges to resize it; it reopens at that size.

| Key | Action |
|---|---|
| `↵` / `⌘1…9` | Paste the focused / numbered copy; with several selected, paste them as one block |
| `⌥↵` | Paste the original, without formatting or tidying |
| `⌘O` | Open the page or the app the copy came from |
| `⌘K` or `⌘/` | List every action with its shortcut |
| `⌘Y` | Show the copy in full |
| `⌘E` | Edit the copy; `⌘↵` saves and pastes |
| `⌘T` | Pin to a board, or to a new one |
| `⌘S` | Keep (a kept copy never expires) |
| `⌘C` | Copy without pasting |
| `⌘A`, `⇧↑↓`, `⌘`-click | Select all, extend the selection, pick copies one by one |
| `⌫` / `⌘Z` | Delete the selection / undo the deletions, one by one |
| `→` / `←` | Unfold / fold a group of copies; on Boards, go to the next / previous board |
| `Tab` | Switch between History and Boards |
| `⌘,` | Settings |
| `Esc` | Close a sheet, then clear the selection, then close the palette |

The interface is in English or French (Settings → Language).

Two URLs open the palette from Shortcuts, Alfred or a shell script:

```bash
open "pastille://open"
open "pastille://search?q=invoice"
```

The GNOME extension, until the desktop app replaces it on Linux (PAS-40), keeps its own paste stack. It opens with `Ctrl+P` and pastes the next stack item with `Super+Shift+B`:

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
| `~/Library/Application Support/io.github.perloudo.clipdeck/state.json` | History and boards, encrypted with ChaCha20-Poly1305 |
| `~/Library/Application Support/io.github.perloudo.clipdeck/images/` | Copied images as PNG files, encrypted with the same key |
| `~/Library/Application Support/io.github.perloudo.clipdeck/settings.json` | Settings |
| `~/Library/Application Support/io.github.perloudo.clipdeck/window.json` | The palette's size |
| Login keychain, service `io.github.perloudo.pastille` | The 32-byte history key |
| `~/Library/LaunchAgents/io.github.perloudo.pastille.plist` | Open at login, restart after a crash |

A `state.json` or images written in clear by an earlier version are read once and rewritten
encrypted. If the key no longer opens the file, Pastille moves it to `state.json.unreadable` and
starts an empty history. The interface reads images through Pastille's own `pimg:` address, which
decrypts them in memory; text recognition receives them through a pipe. On Linux, the desktop app
keeps its key in the Secret Service (GNOME Keyring, KWallet).

## Architecture

| | macOS 11+ (and Linux X11) | Linux, GNOME 46+ |
|---|---|---|
| Package | Desktop app, Tauri 2 (`app/`) | GNOME Shell extension (`gnome/`) |
| Opening shortcut | `⇧⌘V`, configurable (`Ctrl+P` on Linux) | `Ctrl+P` |
| Starts with the session | LaunchAgent, restarted after a crash | Enabled extension |
| OCR | `tesseract` if installed | `tesseract` if installed |

On Wayland, ordinary apps can neither watch the clipboard nor paste into other windows; only the
compositor can, hence an extension. On macOS a native app is the only option. Both front-ends share
`core/`, which holds the history model, classification, search, templates, paste tidying and
retention, and is tested once.

```
core/     platform-independent logic (ES modules + .d.ts), shared by both front-ends
app/      Tauri 2 app: Rust (clipboard, privacy filters, paste, tray, shortcut, login item) + TypeScript UI
gnome/    GNOME Shell extension (GJS): panel menu, clipboard watcher, virtual-keyboard paste
scripts/  macOS install script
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

## Roadmap

- Signed and notarised macOS releases (requires an Apple Developer ID)
- The English interface and the paste tidying rules in the GNOME extension
- OCR with Apple Vision on macOS, in place of tesseract

## License

MIT. See [LICENSE](LICENSE).
