<p align="center">
  <img src="app/assets/app-icon.png" width="112" alt="Pastille icon: stacked slips of paper and one dot">
</p>

<h1 align="center">Pastille</h1>

<p align="center">
  <strong>Your clipboard, with a memory.</strong><br>
  A keyboard-first clipboard manager for macOS and Linux. Free, open source, and your copies stay on your computer.
</p>

<p align="center">
  <a href="https://github.com/perloudo/pastille/releases/latest"><img src="https://img.shields.io/github/v/release/perloudo/pastille?label=download&color=4f46e5" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/macOS-12%2B-lightgrey" alt="macOS 12 or later">
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license">
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/demo-dark.gif">
    <img src="docs/media/demo-light.gif" width="440" alt="The Pastille palette: the history, then typing lyo finds the favorite address before a train ticket in the history, then ⌘T adds a reply pasted three times to the favorites">
  </picture>
</p>

You copy a link, then a line of code, and the link is gone. Pastille keeps everything you copy:
press <kbd>⇧</kbd><kbd>⌘</kbd><kbd>V</kbd>, type two letters, hit <kbd>↵</kbd>, and it is pasted
where you were.

<p align="center">
  <a href="#find-anything-you-copied">Find</a> ·
  <a href="#paste-it-clean">Paste clean</a> ·
  <a href="#keep-at-hand-what-comes-back">Favorites</a> ·
  <a href="#private-by-design">Privacy</a> ·
  <a href="#install">Install</a> ·
  <a href="#every-shortcut">Shortcuts</a> ·
  <a href="#questions">FAQ</a>
</p>

## Why Pastille

- **The keyboard does everything.** One shortcut opens it, <kbd>⌘</kbd><kbd>K</kbd> lists every
  other action with its key written next to it, and the mouse is optional.
- **It finds things the way you remember them.** `app:mail yesterday` works, accents and typos are
  forgiven, and the text inside screenshots is searchable.
- **It pastes clean.** Tracking parameters come off links, PDF text comes back as paragraphs, and
  answers copied from ChatGPT or Claude lose their "Sure! Here it is:".
- **It keeps secrets out of sight.** Copies from 1Password, API keys, IBANs, card numbers and
  one-time codes are hidden, then forgotten.
- **It stays on your Mac.** The history is encrypted on disk, there is no account, and the only
  network request is the daily update check you agree to.

## Find anything you copied

Text, links, code, colours, images and files from the Finder all land in the history, the latest on
top. Type a few words to search, or narrow it down with a filter: each one turns into a small
pastille under the field, and a click takes it away.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/filter-dark.png">
    <img src="docs/media/filter-light.png" width="440" alt="The filter app:terminal shown as a pastille under the search field, with two copies from Terminal">
  </picture>
</p>

<details>
<summary>Every filter</summary>

| Type | To keep |
|---|---|
| `app:safari` | what came from Safari |
| `type:link`, `type:image`, `type:code`, `type:file`, `type:colour` (or `lien`, `fichier`, `couleur`…) | one kind of copy |
| `today`, `yesterday`, `monday`… (or `aujourd'hui`, `hier`, `lundi`…) | what you copied that day |
| `"hier soir"` | the words themselves, quotes and all |

</details>

Each row says what it is at a glance: a colour shows its swatch, a link its site, a file its name.
A long copy gets a title, such as the subject of a mail, a heading, the function some code defines
or the error a trace ends with. When no rule finds one and the Mac has Apple Intelligence, the
on-device model writes a few words instead. Pastille also remembers where you copied from, the web
page or the window, and <kbd>⌘</kbd><kbd>O</kbd> takes you back there.

## Paste it clean

What you paste is what you meant to copy.

| You copied | Pastille pastes |
|---|---|
| `https://shop.example/item?id=42&utm_source=news&fbclid=…` | `https://shop.example/item?id=42` |
| A paragraph from a PDF, broken at every line | The paragraph, in one piece |
| "Sure! Here it is: …" and "Let me know if…" around an AI answer | The answer, with its Markdown turned into bold, lists and tables in Mail or Slack |
| Rich text | Rich text, or plain text with <kbd>⌥</kbd><kbd>↵</kbd> |
| Files from the Finder | The files |

Need several things at once? Select them with <kbd>⇧</kbd><kbd>↓</kbd> or <kbd>⌘</kbd>-click, and
<kbd>↵</kbd> pastes them as one block, one per line. Into a Markdown editor or a terminal, Markdown
stays as it is.

## Keep at hand what comes back

Most of the time you paste what you just copied, so the latest copy is always on top. Your address,
an email, a reply you send every week come back again and again: <kbd>⌘</kbd><kbd>T</kbd> keeps a
copy in your favorites for good. Type a few letters later, and a matching favorite shows up before
the history. A copy you have pasted three times gets a nudge in the status line.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/search-dark.png">
    <img src="docs/media/search-light.png" width="440" alt="Typing lyo: the favorite address in Lyon comes first, then a train ticket to Lyon from the history">
  </picture>
</p>

Favorites can be sorted into groups (<kbd>⌘</kbd><kbd>K</kbd> → *Add to a group…*), and snippets can
carry `{{date}}`, `{{time}}`, `{{datetime}}` and `{{clipboard}}`. Any search can become a group too:
save `app:figma type:colour` and every colour you copy in Figma lands there by itself.

## Private by design

- Copies that password managers mark as concealed or transient (the
  [nspasteboard.org](http://nspasteboard.org) types used by 1Password, KeePassXC and others) never
  reach the history. Password apps are left out from the start, and you can exclude any other app.
- Keys and tokens (`sk-`, `ghp_`, `xox…-`, `AKIA`, `AIza`, `glpat-`, JWTs, private keys), IBANs, card
  numbers and French social security numbers, each checked by its check digits, are masked in the
  list and forgotten after an hour. A six-digit one-time code goes as soon as you paste it.
- A command copied in a browser that would download and run a script, run hidden text or lift a
  download's quarantine asks before it lands in a terminal: the "paste this to prove you are human"
  scam stops there.
- The history and its images are encrypted on disk with a key kept in your keychain.

<details>
<summary>More: invisible characters, retention, pause</summary>

- Characters nobody sees (Unicode tags, zero-width spaces, direction controls) are counted in the
  row, what they spell is shown in the preview (<kbd>⌘</kbd><kbd>Y</kbd>), and they are left out of
  the paste. Emoji and scripts keep the joins they need.
- Choose how long copies stay: a day, a week, a month, three months or forever. Favorites stay until
  you remove them.
- Pause for an hour from <kbd>⌘</kbd><kbd>K</kbd> or the menu bar, or type *pause* in
  <kbd>⌘</kbd><kbd>K</kbd> for 5 minutes or until tomorrow. Recording picks up again by itself.
- The only network request is the update check, once a day, if you said yes when Pastille asked.
  It reads the latest release's `appcast.xml` on GitHub and sends nothing about you or your copies.

</details>

## Install

Download `Pastille_<version>_universal.dmg` from the
[latest release](https://github.com/perloudo/pastille/releases/latest) (Apple silicon and Intel,
macOS 12 or later), open it and drag Pastille to Applications.

> [!IMPORTANT]
> The build is not notarised, so the first time macOS refuses to open it. Open System Settings →
> Privacy & Security and click **Open Anyway**, or run
> `xattr -dr com.apple.quarantine /Applications/Pastille.app`.

Pastille pastes by pressing <kbd>⌘</kbd><kbd>V</kbd> in the app you were using, which needs the
Accessibility permission: on the first paste it explains why and opens the right setting. Every
release is signed with the same certificate, so macOS asks for the keychain (choose *Always Allow*)
and for Accessibility once, and keeps both across updates. Pastille then updates itself; an update
is installed only if it carries the project's EdDSA signature.

### Linux (Ubuntu, GNOME)

Pastille runs on Ubuntu 24.04 and later with GNOME, from source, for your user only:

```bash
sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-1 \
  tesseract-ocr tesseract-ocr-fra   # Tesseract is optional: it lets search read images
git clone https://github.com/perloudo/pastille && cd pastille
scripts/install-linux.sh             # scripts/install-linux.sh --uninstall removes it
```

The script builds Pastille with Node.js 22 and Rust, installs it in `~/.local`, and starts it.
Pastille then adds its shortcut to GNOME's keyboard shortcuts (<kbd>Ctrl</kbd><kbd>P</kbd>; in its
settings, click the shortcut and type another), opens at login, and keeps the history's key in the
GNOME keyring. The palette drops down under the top bar of the primary screen, below its icon.
In the palette <kbd>Ctrl</kbd> and <kbd>Alt</kbd> play the parts of <kbd>⌘</kbd> and <kbd>⌥</kbd>.

> [!NOTE]
> Wayland lets no app press keys in another, so Pastille runs on XWayland. It pastes for you in
> apps that run there too (Chrome, VS Code, Electron apps); in the others (Firefox, GNOME apps) the
> choice is on the clipboard: press <kbd>Ctrl</kbd><kbd>V</kbd>.

<details>
<summary>Build from source</summary>

With Node.js 22 and the Xcode command line tools:

```bash
git clone https://github.com/perloudo/pastille && cd pastille
npm ci
APPLE_SIGNING_IDENTITY="<your code-signing identity>" macos/scripts/install.sh
```

The script builds the native `Pastille.app`, replaces any installed Pastille, and registers a
LaunchAgent: Pastille opens at login, restarts if it stops abnormally, and stays closed after you quit
it from the menu bar.

macOS ties the Accessibility permission to the app's code signature. A build signed ad hoc (without
`APPLE_SIGNING_IDENTITY`) counts as a new app after every rebuild. Any stable identity works,
including a self-signed code-signing certificate in your login keychain. After you change identity,
remove the old entry once:

```bash
tccutil reset Accessibility io.github.perloudo.pastille
```

</details>

## Every shortcut

Open the palette with <kbd>⇧</kbd><kbd>⌘</kbd><kbd>V</kbd> (or <kbd>⌘</kbd><kbd>P</kbd>,
<kbd>⌥</kbd><kbd>⌘</kbd><kbd>V</kbd>, <kbd>⌃</kbd><kbd>⌘</kbd><kbd>V</kbd> in the settings), or click
the menu bar icon. You never need to learn this table: <kbd>⌘</kbd><kbd>K</kbd> lists every action
with its key, the most used first.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/actions-dark.png">
    <img src="docs/media/actions-light.png" width="440" alt="⌘K: the list of actions, each with its shortcut">
  </picture>
</p>

| Key | Action |
|---|---|
| <kbd>↵</kbd> · <kbd>⌘</kbd><kbd>1</kbd>…<kbd>9</kbd> | Paste the focused or numbered copy; several selected paste as one block |
| <kbd>⌥</kbd><kbd>↵</kbd> | Paste the original, without formatting or tidying |
| <kbd>⌘</kbd><kbd>T</kbd> | Add to your favorites |
| <kbd>⌘</kbd><kbd>K</kbd> | Every action, with its shortcut |
| <kbd>⌘</kbd><kbd>Y</kbd> · <kbd>⌘</kbd><kbd>E</kbd> | Show the copy in full · edit it (<kbd>⌘</kbd><kbd>↵</kbd> saves and pastes) |
| <kbd>⌘</kbd><kbd>O</kbd> | Open the page or the app the copy came from |
| <kbd>⌘</kbd><kbd>C</kbd> | Copy without pasting |
| <kbd>⌘</kbd><kbd>A</kbd> · <kbd>⇧</kbd><kbd>↑</kbd><kbd>↓</kbd> · <kbd>⌘</kbd>-click | Select all, extend the selection, pick copies one by one |
| <kbd>⌫</kbd> · <kbd>⌘</kbd><kbd>Z</kbd> | Delete the selection · undo, as many times as needed |
| <kbd>Tab</kbd> | Switch between History and Favorites |
| <kbd>←</kbd> <kbd>→</kbd> | On Favorites, go to the previous or next group |
| <kbd>⌘</kbd><kbd>,</kbd> | Settings |
| <kbd>Esc</kbd> | Close a sheet, then clear the selection, then close the palette |

Shortcuts, Alfred or a shell script can open the palette too:

```bash
open "pastille://open"
open "pastille://search?q=invoice"
```

The interface speaks English or French (Settings → Language).

## What Pastille does not do

- It does not sync between Macs. Your history never leaves the one it was copied on.
- It runs on macOS only, 12 or later.
- It is not notarised by Apple yet (see [Install](#install)).

## Questions

<details>
<summary>What leaves my Mac?</summary>

Nothing you copied. The one request Pastille makes is the daily update check, if you allowed it,
which reads `appcast.xml` from the latest GitHub release.

</details>

<details>
<summary>Where are my copies, and how do I remove everything?</summary>

| Path | Content |
|---|---|
| `~/Library/Application Support/io.github.perloudo.pastille/state.json` | History and favorites, encrypted with ChaCha20-Poly1305 |
| `~/Library/Application Support/io.github.perloudo.pastille/images/` | Copied images, encrypted with the same key |
| `~/Library/Application Support/io.github.perloudo.pastille/settings.json` | Settings |
| Login keychain, service `io.github.perloudo.pastille` | The 32-byte history key |
| `~/Library/LaunchAgents/io.github.perloudo.pastille.plist` | Open at login, restart after a crash |

To remove Pastille, quit it from the menu bar, delete the app, then these files. If the key no longer
opens the history, Pastille moves it to `state.json.unreadable` and starts an empty one.

</details>

<details>
<summary>Do I need Apple Intelligence?</summary>

No. Without it, a long copy that no rule names shows its first words instead of a title written by
the on-device model. Everything else works the same.

</details>

<details>
<summary>Why does it ask for Accessibility?</summary>

To press <kbd>⌘</kbd><kbd>V</kbd> for you in the app you were using. Without it, Pastille can still
copy a choice to the clipboard for you to paste.

</details>

## For developers

<details>
<summary>Architecture, tests and the README pictures</summary>

`core/` holds the history model, classification, search, templates, paste tidying and retention, as
plain JavaScript tested once. The palette's code in `app/src` runs on it. The Mac app in `macos/` is
AppKit, with that JavaScript run by JavaScriptCore and no web view.
The Linux app is the Tauri app in `app/src-tauri`: the same palette in a web view, with each
platform's clipboard, shortcut and login in its own module (`macos.rs`, `linux.rs`, `gnome.rs`).

```
core/     platform-independent logic (ES modules + .d.ts)
app/      the palette's code in TypeScript, its end-to-end tests in Chromium, and the Tauri app (Linux)
macos/    the native macOS app: AppKit, the shared core run by JavaScriptCore
scripts/  install (macOS, Linux), signature check, README pictures
.github/  release workflow: the universal .dmg, built on each version tag
```

```bash
npm ci
npm test               # core and palette unit tests (node --test)
npm run e2e            # the palette in Chromium, the native side faked (Playwright)
npm run macos:test     # the native app's tests
scripts/readme-media.sh  # redraws docs/media from the real palette, in memory, never on screen
```

</details>

## License

MIT, see [LICENSE](LICENSE).

<p align="center">
  <a href="https://github.com/perloudo/pastille/releases/latest"><strong>Download Pastille for macOS</strong></a>
</p>
