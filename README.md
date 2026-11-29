<p align="center">
  <img src="app/assets/app-icon.png" width="96" alt="Pastille icon: stacked slips of paper and one dot">
</p>

<h1 align="center">Pastille</h1>

<p align="center">
  <strong>Your clipboard, with a memory.</strong><br>
  A keyboard-first clipboard manager for macOS.<br>
  Free, open source (MIT), and everything stays on your machine.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="License: MIT">
  <img src="https://img.shields.io/badge/macOS-12%2B-lightgrey" alt="macOS 12 or later">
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
- **It's yours.** MIT licensed, no telemetry, and no network requests but the update check you agree to. Read the code, change it, share it.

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

### Keep what you paste again and again in your favorites

Most of the time you paste what you just copied, so the history always opens on your latest copy and
nothing sits above it. What you paste again and again, your address, your IBAN, a reply you send
often, goes to your favorites: `⌘T` on a copy keeps it there for good, no question asked. Then type a
few letters, `rue` or `iban`: a matching favorite comes first, before the history, without leaving it.
A copy you have pasted three times gets a nudge in the status line.

Want some order? `⌘K` → *Add to a group…* sorts favorites into groups (Addresses, Replies, Code), and
`⌘T` then adds to the group you used last. On Favorites, `←` and `→` flip between groups, and `⌘K` →
*Go to a group…* jumps to one by name. Snippets can carry `{{date}}`, `{{time}}`, `{{datetime}}` and
`{{clipboard}}`.

The fun part: any search can become a group. Type `app:figma type:colour`, then `⌘K` → *Save this
search as a group*, and every colour you copy in Figma shows up there by itself. No rules to set up,
the search is the rule.

Changed your mind? `⌫` deletes and `⌘Z` brings things back, as many times as you need. From `⌘K` you
can also keep nothing more from one app (what it left goes too), or forget one day; your favorites
stay put. `⌘K` opens short: rare and destructive actions show up once you type them.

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
- Choose how long copies stay: a day, a week, a month, three months or forever. Favorites stay
  until you remove them.
- Need a moment off the record? Pause for an hour from `⌘K` or the menu bar; type *pause* in `⌘K`
  for 5 minutes or until tomorrow. Recording picks up again by itself.
- The history and the images are encrypted on disk. The only network request Pastille makes is the
  update check, once a day, if you said yes when it asked (Settings can change that answer): it reads
  the latest release's `appcast.xml` on GitHub and sends nothing about you or your copies.

## Install

### macOS 12 or later

Download `Pastille_<version>_universal.dmg` from the
[latest release](https://github.com/perloudo/pastille/releases/latest) (Apple silicon and Intel),
open it and drag Pastille to Applications. The build is not notarised: the first time, macOS refuses
to open it. Open System Settings → Privacy & Security and click "Open Anyway", or run
`xattr -dr com.apple.quarantine /Applications/Pastille.app`. Release builds are signed with
Pastille's own certificate, the same for every version, so macOS asks for the keychain (choose
"Always Allow") and the Accessibility permission (see below) once, and keeps them across updates. It replaces an earlier Pastille and
keeps its history. From then on, Pastille updates itself: the second time it starts, it asks whether
to check for updates, and "Check for Updates…" in the menu bar menu looks right away. An update is
installed only if it carries the project's EdDSA signature.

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
| `⌘T` | Add to your favorites (`⌘S` does the same); `⌘K` → *Add to a group…* picks the group |
| `⌘C` | Copy without pasting |
| `⌘A`, `⇧↑↓`, `⌘`-click | Select all (with something typed, `⌘A` selects the text first, then the copies), extend the selection, pick copies one by one |
| `⌫` / `⌘Z` | Delete the selection / undo the deletions, one by one |
| `→` / `←` | On Favorites, go to the next / previous group; `←` also leaves `⌘K` and `⌘Y`, as `Esc` does |
| `Tab` | Switch between History and Favorites |
| `⌘,` | Settings |
| `Esc` | Close a sheet, then clear the selection, then close the palette |

The interface is in English or French (Settings → Language).

Two URLs open the palette from Shortcuts, Alfred or a shell script:

```bash
open "pastille://open"
open "pastille://search?q=invoice"
```

## Data on disk (macOS)

| Path | Content |
|---|---|
| `~/Library/Application Support/io.github.perloudo.pastille/state.json` | History and favorites, encrypted with ChaCha20-Poly1305 |
| `~/Library/Application Support/io.github.perloudo.pastille/images/` | Copied images as PNG files, encrypted with the same key |
| `~/Library/Application Support/io.github.perloudo.pastille/settings.json` | Settings |
| Login keychain, service `io.github.perloudo.pastille` | The 32-byte history key |
| `~/Library/LaunchAgents/io.github.perloudo.pastille.plist` | Open at login, restart after a crash |

A `state.json` or images written in clear by an earlier version are read once and rewritten
encrypted. If the key no longer opens the file, Pastille moves it to `state.json.unreadable` and
starts an empty history. The interface reads images through Pastille's own `pimg:` address, which
decrypts them in memory.

## Architecture

Pastille is a Mac app. `core/` holds the history model, classification, search, templates, paste
tidying and retention, as plain JavaScript tested once; the palette's code in `app/src` runs on it.

```
core/     platform-independent logic (ES modules + .d.ts)
app/      Tauri 2 app: Rust (clipboard, privacy filters, paste, tray, shortcut, login item) + TypeScript UI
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
```

`npm run e2e` serves `app/e2e/index.html`, where `app/e2e/fake-backend.ts` answers the Tauri
commands and emits the events of the Rust side. Run `npx playwright install chromium-headless-shell`
once beforehand.

On macOS, `cargo test` also checks the native clipboard code (refused password-manager copies,
HTML, RTF and files written back, Pastille's own copies) on a private pasteboard created for the
test: no window opens and the user's clipboard is left alone.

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

## License

MIT. See [LICENSE](LICENSE).
