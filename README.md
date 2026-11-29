<p align="center">
  <img src="app/assets/app-icon.png" width="96" alt="Pastille icon: stacked slips of paper and one dot">
</p>

<h1 align="center">Pastille</h1>

<p align="center">
  <strong>Your clipboard, with a memory.</strong><br>
  A keyboard-first clipboard manager for macOS, with a sibling GNOME Shell extension.<br>
  Free, open source (MIT), and everything stays on your machine.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="License: MIT">
  <img src="https://img.shields.io/badge/macOS-12%2B-lightgrey" alt="macOS 12 or later">
  <img src="https://img.shields.io/badge/GNOME-46%2B-lightgrey" alt="GNOME 46 or later">
</p>

<p align="center">
  <a href="https://github.com/perloudo/pastille/releases/latest"><strong>Download for macOS (.dmg)</strong></a>
</p>

<p align="center">
  <img src="docs/screenshot-pastille.png" width="720" alt="The Pastille palette in light and dark appearance">
</p>

You copy something, you copy something else, and the first thing is gone. Pastille keeps it. Press
`⇧⌘V`, type two letters, hit `↵`, and it's pasted where you were. No subscription, no account, no
cloud: your copies never leave your Mac, and the history on disk is encrypted.

## Why Pastille

- **One shortcut, then the keyboard does the rest.** A search field, a list, and `⌘K` for every other
  action, with its shortcut written next to it. Nothing to learn by heart.
- **It finds things the way you remember them.** Not the exact words, but where and when:
  `app:mail yesterday` works. The copies you use most come first.
- **It pastes clean.** Tracking junk comes off links, PDF text comes back as real paragraphs, and
  formatting stays when you want it (`⌥↵` when you don't).
- **It keeps your secrets out of sight.** Password managers, API keys, IBANs, card numbers and
  one-time codes are hidden or forgotten on their own.
- **It's yours.** MIT licensed, no network requests, no telemetry. Read the code, change it, share it.

Pastille was first published as Clipdeck. The Mac app and the GNOME extension take their history
and settings along the first time they start under the new name.

## What it does

### Find anything you copied

Text, links, code, images and files from the Finder all land in the history. Search shrugs off
accents and the odd typo, and even reads the text inside screenshots, with Apple Vision on the Mac.

Narrow things down with a few words; each filter turns into a little pastille under the search field,
and a click takes it away:

| Type | To keep |
|---|---|
| `app:safari` | what came from Safari |
| `type:link`, `type:image`, `type:code`, `type:file`, `type:colour` (or `lien`, `fichier`, `couleur`…) | one kind of copy |
| `today`, `yesterday`, `monday`… (or `aujourd'hui`, `hier`, `lundi`…) | what you copied that day |
| `"hier soir"` | the words themselves, quotes and all |

Every row tells you what it is at a glance: a colour shows its swatch, a link its site, files their
names. A long copy gets a title: the subject of a mail, a heading, the function a piece of code
defines, the shape of some JSON, the error a trace ends with. When none of these rules finds one and
the Mac has Apple Intelligence, the on-device model writes a few words instead, and they can be
searched. Without Apple Intelligence, nothing changes: the row shows the copy's first words. It also remembers where you copied it, the web page (from Chrome, Arc, Edge and Brave) or the
window (with the Accessibility permission), and `⌘O` takes you straight back there. Copy the same
thing five times and you still get one tidy row that says so. Every copy keeps its own row, its
source and its `⌘` number, even ten in a row from the same app.

### Paste it right

`↵` pastes into the app you were using. On the way, links lose their tracking parameters (`utm_*`,
`fbclid`, `gclid` and friends), and text from a PDF reader is stitched back into paragraphs. Rich
text keeps its formatting and files go back as files. Want it raw? `⌥↵` pastes the original.

Answers copied from an AI chat (ChatGPT, Claude, Gemini, Mistral, Perplexity and the others, as apps
or web pages) are pasted as their content: no "Sure! Here it is:" on top, no "Let me know if…" at the
bottom, and the Markdown becomes bold, lists and tables in Mail or Slack. Into a Markdown editor or a
terminal, the Markdown stays as it is. Settings → *Paste AI answers without courtesies or Markdown
marks* turns this off.

Need several things at once? Select them (`⇧↓`, `⌘A` or `⌘`-click) and `↵` pastes them as one block,
one per line. `⌘K` can join them with commas or spaces instead. And on a screenshot whose text was
read, `⌘K` pastes the text rather than the picture.

### Keep what matters on boards

`⌘T` pins a copy to a board: your addresses, your replies, your snippets. Boards you use most sit at
the top of the list. On Boards, `←` and `→` flip between them, and `⌘K` → *Go to a board…* jumps to
one by name. Snippets can carry `{{date}}`, `{{time}}`, `{{datetime}}` and `{{clipboard}}`.

The fun part: any search can become a board. Type `app:figma type:colour`, then `⌘K` → *Save this
search as a board*, and every colour you copy in Figma shows up there by itself. No rules to set up,
the search is the rule.

Changed your mind? `⌫` deletes and `⌘Z` brings things back, as many times as you need. From `⌘K` you
can also clear out everything from one app, or from one day; the copies you chose to keep stay put.

### Private by design

- Copies that password managers flag as concealed or transient (the [nspasteboard.org](http://nspasteboard.org)
  types used by 1Password, KeePassXC and others) never reach the history.
- Exclude any app, and its copies are never recorded.
- Things that look like keys or tokens (`sk-`, `ghp_`, `xox…-`, `AKIA`, `AIza`, `glpat-`, JWTs,
  private keys), IBANs, card numbers and French social security numbers (each checked by its check
  digits) are masked in the list and forgotten after an hour.
- A one-time code (six digits on their own, like `482 913`) is forgotten as soon as you paste it, or
  two minutes after you copied it.
- Characters nobody sees (Unicode tags, zero-width spaces, direction controls) are counted in the
  row, what they spell is shown in the preview (`⌘Y`), and they are left out of the paste. Emoji and
  scripts keep the joins they need.
- A command copied in a browser that would download and run a script, decode hidden text and run
  it, run an AppleScript or lift the quarantine of a download asks for a confirmation before it
  lands in a terminal: the "paste this to prove you are human" scam.
- Choose how long copies stay: a day, a week, a month, three months or forever. Starred copies stay
  until you say otherwise.
- Need a moment off the record? Pause for 5 minutes, an hour or until tomorrow from `⌘K` (an hour
  from the menu bar). Recording picks up again by itself.
- The history and the images are encrypted on disk, and Pastille makes no network requests at all.

## Install

### macOS 12 or later

Download `Pastille_<version>_universal.dmg` from the
[latest release](https://github.com/perloudo/pastille/releases/latest) (Apple silicon and Intel),
open it and drag Pastille to Applications. The build is not notarised: the first time, macOS refuses
to open it. Open System Settings → Privacy & Security and click "Open Anyway", or run
`xattr -dr com.apple.quarantine /Applications/Pastille.app`. Release builds are signed ad hoc, so
after each update macOS asks once more for the keychain (choose "Always Allow") and the
Accessibility permission (see below) has to be given again. It replaces an earlier Pastille and
keeps its history.

Or build from source with Node.js 22 and the Xcode command line tools:

```bash
git clone https://github.com/perloudo/pastille && cd pastille
npm ci
APPLE_SIGNING_IDENTITY="<your code-signing identity>" macos/scripts/install.sh
```

The script builds the native `Pastille.app`, replaces any installed Pastille (the earlier Tauri app
included), and registers a LaunchAgent. Pastille then opens at login, restarts if it stops abnormally, and stays closed after
you quit it from the menu bar.

Pastille pastes by pressing `⌘V` in the app you were using, which requires the Accessibility
permission. On the first paste it explains this and opens System Settings → Privacy & Security →
Accessibility. macOS ties the permission to the app's code signature: a build signed ad hoc (without
`APPLE_SIGNING_IDENTITY`) counts as a new app after every rebuild, and the permission has to be given
again. Any stable identity works, including a self-signed code-signing certificate in your login
keychain. After you change identity, remove the old entry once:

```bash
tccutil reset Accessibility io.github.perloudo.pastille
```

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
History tab with an empty search. The palette keeps one size, 360 × 480.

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
| `→` / `←` | On Boards, go to the next / previous board; `←` also leaves `⌘K`, `⌘T` and `⌘Y`, as `Esc` does |
| `Tab` | Switch between History and Boards |
| `⌘,` | Settings |
| `Esc` | Close a sheet, then clear the selection, then close the palette |

The interface is in English or French (Settings → Language).

Two URLs open the palette from Shortcuts, Alfred or a shell script:

```bash
open "pastille://open"
open "pastille://search?q=invoice"
```

The GNOME extension keeps its own paste stack. It opens with `Ctrl+P` and pastes the next stack item with `Super+Shift+B`:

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
| `~/Library/Application Support/io.github.perloudo.pastille/state.json` | History and boards, encrypted with ChaCha20-Poly1305 |
| `~/Library/Application Support/io.github.perloudo.pastille/images/` | Copied images as PNG files, encrypted with the same key |
| `~/Library/Application Support/io.github.perloudo.pastille/settings.json` | Settings |
| Login keychain, service `io.github.perloudo.pastille` | The 32-byte history key |
| `~/Library/LaunchAgents/io.github.perloudo.pastille.plist` | Open at login, restart after a crash |

Pastille was first published as Clipdeck (`io.github.perloudo.clipdeck`): at its first start under
its own name, it moves that folder to `io.github.perloudo.pastille` and its history comes along.
A `state.json` or images written in clear by an earlier version are read once and rewritten
encrypted. If the key no longer opens the file, Pastille moves it to `state.json.unreadable` and
starts an empty history. The interface reads images through Pastille's own `pimg:` address, which
decrypts them in memory.

## Architecture

| | macOS 12+ | Linux, GNOME 46+ |
|---|---|---|
| Package | Native app: AppKit, the palette's code run by JavaScriptCore (`macos/`, `app/src`) | GNOME Shell extension (`gnome/`) |
| Opening shortcut | `⇧⌘V`, configurable | `Ctrl+P` |
| Starts with the session | LaunchAgent, restarted after a crash | Enabled extension |
| OCR | Apple Vision | `tesseract` if installed |

The desktop app is macOS-only for now. It ran on Linux under X11 through fallbacks scattered in the
code, with gaps (no password-manager detection); Linux will come back as a platform module of its
own, X11 and Wayland, rather than as the other branch of each condition.

On Wayland, ordinary apps can neither watch the clipboard nor paste into other windows; only the
compositor can, hence an extension. On macOS a native app is the only option. Both front-ends share
`core/`, which holds the history model, classification, search, templates, paste tidying and
retention, and is tested once.

```
core/     platform-independent logic (ES modules + .d.ts), shared by both front-ends
app/      Tauri 2 app: Rust (clipboard, privacy filters, paste, tray, shortcut, login item) + TypeScript UI
gnome/    GNOME Shell extension (GJS): panel menu, clipboard watcher, virtual-keyboard paste
scripts/  macOS install script
macos/    native macOS app (preview): AppKit, the shared core run by JavaScriptCore, no web view
.github/  release workflow: the universal .dmg, built on each version tag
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
mkdir -p $XDG_DATA_HOME/gnome-shell/extensions && cp -r gnome/dist/pastille@perloudo.github.io $_/
dbus-run-session -- bash -c 'gsettings set org.gnome.shell enabled-extensions "[\"pastille@perloudo.github.io\"]";
  gnome-shell --nested --wayland'
```

### Native macOS app (preview)

`macos/` is Pastille for macOS without a web view. The palette's behaviour is the web palette's own
code (`app/src/controller.ts` and everything under it, started by `app/src/host.ts`), run by
JavaScriptCore; AppKit draws the view it describes (`app/src/viewmodel.ts`) and does what it asks of
the system, as the Rust side does for the Tauri app. Every feature, shortcut and word is therefore
the same in both. At rest it takes about 14 MB, against about 74 MB for the Tauri app and its web
view processes. It reads and writes the same history, settings and keychain item, so it can
replace the Tauri app on a Mac.

```bash
npm run macos:test                  # the Swift package's tests (the engine is bundled first)
npm run macos:build                 # macos/build/Pastille.app, universal; add -- --dmg for a disk image
macos/scripts/build-app.sh --dev    # "Pastille Dev": its own history, key in a file, pastille-dev://
```

The development build runs next to an installed Pastille and never asks for the keychain, however
often it is rebuilt.

### Releasing

Raise `version` in `app/src-tauri/tauri.conf.json`, commit, then push a matching tag:

```bash
git tag v0.2.1 && git push origin v0.2.1
```

The Release workflow builds `Pastille.app` and `Pastille_<version>_universal.dmg` (Apple silicon
and Intel) on a macOS runner and attaches them to a draft GitHub release. It stops if the tag does
not match the version. Check the draft, then publish it from the Releases page.

## Roadmap

- Signed and notarised macOS releases (requires an Apple Developer ID)
- The English interface and the paste tidying rules in the GNOME extension
- The desktop app on Linux again, as a platform module (X11, and Wayland outside GNOME)
- The GNOME extension on GNOME 42–45 (Ubuntu 22.04)

## License

MIT. See [LICENSE](LICENSE).
