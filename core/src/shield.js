// SPDX-License-Identifier: MIT
// What a copy may hide: characters nobody sees (instructions for an AI, a word split to fool a
// filter) and shell commands that a web page asks you to paste into a terminal ("ClickFix").
// Rules only, no model.

/**
 * Apps that run what is pasted into them: bundle identifiers on macOS, window classes on Linux
 * (lower case, as the GNOME Shell extension names an app).
 */
export const TERMINALS = [
    'com.apple.Terminal', 'com.googlecode.iterm2', 'com.mitchellh.ghostty', 'dev.warp.Warp-Stable',
    'net.kovidgoyal.kitty', 'io.alacritty', 'org.alacritty', 'co.zeit.hyper', 'com.github.wez.wezterm',
    'gnome-terminal', 'gnome-terminal-server', 'org.gnome.terminal', 'org.gnome.console', 'kgx', 'org.gnome.ptyxis',
    'ptyxis', 'kitty', 'alacritty', 'org.wezfurlong.wezterm', 'tilix', 'com.gexperts.tilix', 'terminator', 'konsole',
    'org.kde.konsole', 'xterm', 'xfce4-terminal', 'foot', 'ghostty', 'dev.warp.warp', 'warp', 'blackbox',
    'com.raggesilver.blackbox', 'io.elementary.terminal', 'guake', 'tabby', 'hyper',
];

/** Browsers, where a page can put anything on the clipboard (macOS bundles, then Linux window classes). */
export const BROWSERS = [
    'com.apple.Safari', 'com.google.Chrome', 'company.thebrowser.Browser', 'com.microsoft.edgemac',
    'com.brave.Browser', 'org.mozilla.firefox', 'com.operasoftware.Opera', 'com.vivaldi.Vivaldi',
    'app.zen-browser.zen', 'com.kagi.kagimacOS',
    'firefox', 'firefox-esr', 'firefox_firefox', 'google-chrome', 'google-chrome-beta', 'chromium', 'chromium-browser',
    'brave-browser', 'microsoft-edge', 'vivaldi-stable', 'opera', 'zen', 'librewolf', 'org.gnome.epiphany',
];

const TAG_BLACK_FLAG = 0x1F3F4;
const TAG_CANCEL = 0xE007F;
const isTag = cp => cp === 0xE0001 || (cp >= 0xE0020 && cp <= 0xE007F);
const isSelector = cp => (cp >= 0xFE00 && cp <= 0xFE0F) || (cp >= 0xE0100 && cp <= 0xE01EF);
const ALWAYS_HIDDEN = cp => cp === 0x200B || (cp >= 0x2060 && cp <= 0x2064) || cp === 0xFEFF || cp === 0x180E ||
    (cp >= 0x202A && cp <= 0x202E) || (cp >= 0x2066 && cp <= 0x2069);
const PICTO = /\p{Extended_Pictographic}/u;
const LETTER = /[\p{L}\p{M}]/u;
const SKIN = cp => cp >= 0x1F3FB && cp <= 0x1F3FF;
const isPicto = cp => cp !== undefined && PICTO.test(String.fromCodePoint(cp));
const isLetter = cp => cp !== undefined && LETTER.test(String.fromCodePoint(cp));

/** The length of the run of code points from `i` that `test` accepts. */
function runLength(cps, i, test) {
    let j = i;
    while (j < cps.length && test(cps[j]))
        j++;
    return j - i;
}

/** A run of tag characters that spells a flag (🏴 + letters + cancel), as emoji do. */
function isFlagTags(cps, start, length) {
    return cps[start - 1] === TAG_BLACK_FLAG && cps[start + length - 1] === TAG_CANCEL && length <= 7;
}

function decodeTags(run) {
    return run.filter(cp => cp >= 0xE0020 && cp <= 0xE007E).map(cp => String.fromCharCode(cp - 0xE0000)).join('');
}

function decodeSelectors(run) {
    const bytes = run.map(cp => cp <= 0xFE0F ? cp - 0xFE00 : cp - 0xE0100 + 16);
    try {
        return new TextDecoder('utf-8', {fatal: true}).decode(new Uint8Array(bytes));
    } catch {
        return '';
    }
}

/**
 * Marks each code point a reader cannot see and that nothing legitimate needs, and gathers what
 * hidden runs spell.
 * @param {number[]} cps
 * @returns {{hidden: boolean[], messages: string[]}}
 */
function scan(cps) {
    const hidden = cps.map(() => false);
    const messages = [];
    let i = 0;
    while (i < cps.length) {
        const cp = cps[i];
        if (isTag(cp)) {
            const n = runLength(cps, i, isTag);
            if (!isFlagTags(cps, i, n)) {
                hidden.fill(true, i, i + n);
                messages.push(decodeTags(cps.slice(i, i + n)));
            }
            i += n;
            continue;
        }
        if (isSelector(cp)) {
            const n = runLength(cps, i, isSelector);
            if (n >= 2) {
                hidden.fill(true, i, i + n);
                messages.push(decodeSelectors(cps.slice(i, i + n)));
            }
            i += n;
            continue;
        }
        if (ALWAYS_HIDDEN(cp))
            hidden[i] = true;
        else if (cp === 0x200D)
            hidden[i] = !((isPicto(cps[i - 1]) || cps[i - 1] === 0xFE0F || SKIN(cps[i - 1])) && isPicto(cps[i + 1]));
        else if (cp === 0x200C)
            hidden[i] = !(isLetter(cps[i - 1]) && isLetter(cps[i + 1]));
        i++;
    }
    return {hidden, messages};
}

const codePoints = text => [...(text ?? '')].map(c => c.codePointAt(0));

/**
 * How many hidden characters a text holds, and what they spell when they spell something.
 * @param {string} text
 * @returns {{count: number, message: string | null}}
 */
export function hiddenChars(text) {
    const {hidden, messages} = scan(codePoints(text));
    const message = messages.join(' ').replace(/\s+/g, ' ').trim();
    return {count: hidden.filter(Boolean).length, message: message || null};
}

/** The text without its hidden characters; emoji and scripts keep the joins they need. */
export function stripHidden(text) {
    if (!text)
        return text;
    const cps = codePoints(text);
    const {hidden} = scan(cps);
    if (!hidden.includes(true))
        return text;
    return String.fromCodePoint(...cps.filter((_, i) => !hidden[i]));
}

const RISKS = [
    ['downloadRun', /\b(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:\/(?:usr\/)?bin\/)?(?:ba|z|da|k)?sh\b/i],
    ['downloadRun', /\b(?:ba|z)?sh\b[^\n]*-c\s*["']?\$\(\s*(?:curl|wget)\b/i],
    ['downloadRun', /\b(?:curl|wget)\b[^\n|]*\|\s*(?:python3?|perl|ruby|osascript)\b/i],
    ['downloadRun', /\b(?:curl|wget)\b[^\n]*&&[^\n]*\bchmod\s+(?:\+x|[0-7]*[1357][0-7]*)\b/i],
    ['decodeRun', /\bbase64\s+(?:-d|-D|--decode)\b[^\n]*\|\s*(?:sudo\s+)?(?:\/(?:usr\/)?bin\/)?(?:ba|z)?sh\b/i],
    ['decodeRun', /\beval\s+["']?\$\([^)]*base64/i],
    ['applescript', /\bosascript\s+-e\b/i],
    ['quarantine', /\bxattr\b[^\n]*com\.apple\.quarantine/i],
];

/**
 * What a shell command would do that a stranger should not get you to run, as reason ids.
 * @param {string} text
 * @returns {string[]}
 */
export function riskyCommand(text) {
    const found = RISKS.filter(([, re]) => re.test(text ?? '')).map(([id]) => id);
    return [...new Set(found)];
}

const fromBrowser = item => Boolean(item.source?.url) || BROWSERS.includes(item.app?.bundle);

/**
 * Why pasting `item` into the app `target` deserves a confirmation: a risky command, copied in a
 * browser, about to land in a terminal. Empty when nothing is wrong.
 * @param {object} item
 * @param {string | undefined} target bundle identifier of the app in front
 * @returns {string[]}
 */
export function needsWarning(item, target) {
    if (!target || !TERMINALS.includes(target) || !fromBrowser(item))
        return [];
    return riskyCommand(item.text);
}
