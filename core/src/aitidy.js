// SPDX-License-Identifier: MIT
// An answer copied from an AI chat, pasted as its content: no "Sure! Here it is:" on top, no
// "Let me know if…" at the bottom, and Markdown turned into the formatting the target expects.
// Rules only, no model.

/** Words of a bundle identifier that name an AI chat or a local model: long ones may begin a word
 * ("claudefordesktop"), short ones must be the whole word ("jan", not "janitor"). */
const AI_WORD = /^(?:openai|chatgpt|anthropic|claude|perplexity|gemini|mistral|lechat|deepseek|copilot|moonshot|ollama|lmstudio|chatbox)/;
const AI_SHORT_WORD = /^(?:grok|xai|bard|qwen|kimi|poe|msty|jan|lmstudio)$/;

/** The words of a bundle identifier, split on dots, dashes and capitals: "GeminiMacOS" → gemini, mac, os. */
const bundleWords = bundle => bundle.split(/[.\-_]+|(?<=[a-z0-9])(?=[A-Z])/).map(w => w.toLowerCase()).filter(Boolean);

/** Whether an app is an AI chat or a local model, by its bundle identifier. */
function isAiApp(bundle) {
    return bundleWords(bundle ?? '').some(w => AI_WORD.test(w) || AI_SHORT_WORD.test(w));
}

/** Web pages of AI chats, by host: the site itself or one of its subdomains. */
const AI_HOST = /(?:^|\.)(?:chatgpt\.com|openai\.com|claude\.ai|gemini\.google\.com|aistudio\.google\.com|notebooklm\.google\.com|bard\.google\.com|perplexity\.ai|mistral\.ai|copilot\.microsoft\.com|copilot\.cloud\.microsoft|m365\.cloud\.microsoft|grok\.com|deepseek\.com|qwen\.ai|qwenlm\.ai|kimi\.com|kimi\.ai|poe\.com|meta\.ai|you\.com|phind\.com|lmarena\.ai|t3\.chat|huggingface\.co(?=\/chat)|duck\.ai)$/i;

/** Pages of AI chats that live under a path of a larger site. */
const AI_PATH = /^https?:\/\/(?:www\.)?(?:x\.com\/i\/grok|huggingface\.co\/chat|duckduckgo\.com\/\?.*\bia=chat|google\.[a-z.]+\/search\?.*\budm=50)\b/i;

/** Apps that want Markdown as it is: editors, notes in Markdown, terminals, the AI apps themselves. */
const MARKDOWN_APPS = [
    'md.obsidian', 'net.shinyfrog.bear', 'pro.writer.mac', 'abnerworks.Typora', 'com.microsoft.VSCode',
    'com.todesktop.230313mzl4w4u92', 'dev.zed.Zed', 'com.apple.dt.Xcode', 'com.sublimetext.4',
    'com.panic.Nova', 'com.apple.Terminal', 'com.googlecode.iterm2', 'com.mitchellh.ghostty',
    'dev.warp.Warp-Stable', 'net.kovidgoyal.kitty', 'io.alacritty', 'org.alacritty', 'com.github.wez.wezterm',
    // Linux window classes, as the GNOME Shell extension names an app.
    'code', 'code-oss', 'vscodium', 'cursor', 'obsidian', 'zed', 'dev.zed.zed', 'sublime_text', 'typora',
    'org.gnome.texteditor', 'gnome-text-editor', 'gnome-terminal', 'gnome-terminal-server', 'org.gnome.console',
    'kgx', 'org.gnome.ptyxis', 'kitty', 'alacritty', 'org.wezfurlong.wezterm', 'ghostty', 'tilix', 'konsole',
];

const hostOf = url => {
    try {
        return new URL(url).hostname.replace(/^www\./, '');
    } catch {
        return '';
    }
};

/** Whether a copy was made in an AI chat: its app, or the page it was copied from. */
export function fromAI(item) {
    if (isAiApp(item.app?.bundle))
        return true;
    const url = item.source?.url ?? '';
    return AI_HOST.test(hostOf(url)) || AI_PATH.test(url);
}

/** Whether the app the paste goes to takes Markdown as it is. */
const wantsMarkdown = target => MARKDOWN_APPS.includes(target) || isAiApp(target);

const OPENER = /^(?:bien s[uû]r|certainement|absolument|avec plaisir|volontiers|excellente question|bonne question|parfait|tr[eè]s bien|d['’]accord|voici|sure|certainly|of course|absolutely|great question|good question|happy to help|here(?:['’]s| is| are))\b/i;
const CLOSER = /^(?:n['’]h[eé]site[sz]?|dis-moi|dites-moi|souhaites-tu|souhaitez-vous|veux-tu|voulez-vous|tu veux|vous voulez|si tu (?:veux|souhaites|as)|si vous (?:voulez|souhaitez|avez)|j['’]esp[eè]re que|bonne (?:chance|journ[eé]e|continuation)|let me know|feel free|i hope (?:this|that)|hope this helps|would you like|do you want|want me to|if you(?:['’]d| would) like|if you want|if you have any|good luck)\b/i;
const MAX_OPENER = 120;
const MAX_CLOSER = 200;

const isOpener = p => !p.includes('\n') && p.length <= MAX_OPENER && OPENER.test(p) && /[:!.]$/.test(p);
const isCloser = p => !p.includes('\n') && p.length <= MAX_CLOSER && CLOSER.test(p);
const isRule = p => /^(?:-{3,}|\*{3,}|_{3,})$/.test(p);

/** The answer without its opening and closing courtesies; it never comes back empty. */
export function stripPleasantries(text) {
    const paragraphs = text.trim().split(/\n[ \t]*\n/).map(p => p.trim()).filter(Boolean);
    let start = 0;
    let end = paragraphs.length;
    if (end - start > 1 && isOpener(paragraphs[start]))
        start++;
    if (end - start > 1 && isCloser(paragraphs[end - 1]))
        end--;
    while (end - start > 1 && isRule(paragraphs[end - 1]))
        end--;
    if (start === 0 && end === paragraphs.length)
        return text;
    return paragraphs.slice(start, end).join('\n\n');
}

const MD_HINTS = [/\*\*[^*\n]+\*\*/, /__[^_\n]+__/, /^#{1,6}\s+\S/m, /^```/m, /\[[^\]\n]+\]\([^)\s]+\)/, /`[^`\n]+`/, /^\|.+\|\s*$/m];

/** Whether a text carries Markdown marks a reader would see as noise. */
export function looksMarkdown(text) {
    return MD_HINTS.some(re => re.test(text));
}

const FENCE = /^```[^\n]*\n([\s\S]*?)\n?```\s*$/gm;

function plainInline(line) {
    return line
        .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => t === u ? u : `${t} (${u})`)
        .replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_, a, b) => a ?? b)
        .replace(/(^|[^\w*])\*([^*\s][^*]*?)\*(?!\w)/g, '$1$2')
        .replace(/(^|[^\w])_([^_\s][^_]*?)_(?!\w)/g, '$1$2')
        .replace(/`([^`]+)`/g, '$1');
}

/** The answer as plain text: the words stay, the marks go. */
export function markdownToPlain(text) {
    return text
        .replace(FENCE, (_, code) => code)
        .split('\n')
        .filter(line => !isRule(line.trim()))
        .map(line => line.replace(/^#{1,6}\s+/, '').replace(/^(\s*)\*\s+/, '$1- '))
        .map(plainInline)
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

const escapeHtml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function htmlInline(line) {
    const codes = [];
    const kept = escapeHtml(line).replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
    return kept
        .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => /^https?:\/\//i.test(u) ? `<a href="${u}">${t}</a>` : t)
        .replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_, a, b) => `<strong>${a ?? b}</strong>`)
        .replace(/(^|[^\w*])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>')
        .replace(/(^|[^\w])_([^_\s][^_]*?)_(?!\w)/g, '$1<em>$2</em>')
        // biome-ignore lint/suspicious/noControlCharactersInRegex: \u0000 marks where a code span was set aside.
        .replace(/\u0000(\d+)\u0000/g, (_, n) => `<code>${codes[Number(n)]}</code>`);
}

const BULLET = /^\s*[-*+]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const cells = row => row.trim().replace(/^\||\|$/g, '').split('|').map(c => htmlInline(c.trim()));

/** One block of lines (between blank lines) as HTML. */
function htmlBlock(lines) {
    const first = lines[0];
    if (lines.length === 1 && /^#{1,6}\s+/.test(first))
        return `<h3>${htmlInline(first.replace(/^#{1,6}\s+/, ''))}</h3>`;
    if (lines.every(l => BULLET.test(l)))
        return `<ul>${lines.map(l => `<li>${htmlInline(l.match(BULLET)[1])}</li>`).join('')}</ul>`;
    if (lines.every(l => NUMBERED.test(l)))
        return `<ol>${lines.map(l => `<li>${htmlInline(l.match(NUMBERED)[1])}</li>`).join('')}</ol>`;
    if (lines.length >= 2 && lines.every(l => TABLE_ROW.test(l)) && TABLE_RULE.test(lines[1])) {
        const head = `<tr>${cells(first).map(c => `<th>${c}</th>`).join('')}</tr>`;
        const body = lines.slice(2).map(r => `<tr>${cells(r).map(c => `<td>${c}</td>`).join('')}</tr>`).join('');
        return `<table>${head}${body}</table>`;
    }
    if (lines.every(l => /^>\s?/.test(l)))
        return `<blockquote>${lines.map(l => htmlInline(l.replace(/^>\s?/, ''))).join('<br>')}</blockquote>`;
    if (/^#{1,6}\s+/.test(first))
        return `<h3>${htmlInline(first.replace(/^#{1,6}\s+/, ''))}</h3>${htmlBlock(lines.slice(1))}`;
    return `<p>${lines.map(htmlInline).join('<br>')}</p>`;
}

/** The answer as HTML, for apps that paste rich text: links only to web pages. */
export function markdownToHtml(text) {
    const out = [];
    const parts = text.split(/^```[^\n]*\n([\s\S]*?)\n?```\s*$/m);
    parts.forEach((part, i) => {
        if (i % 2 === 1) {
            out.push(`<pre><code>${escapeHtml(part)}</code></pre>`);
            return;
        }
        part.split(/\n[ \t]*\n/)
            .map(block => block.split('\n').filter(l => l.trim() && !isRule(l.trim())))
            .filter(lines => lines.length)
            .forEach(lines => { out.push(htmlBlock(lines)); });
    });
    return out.join('');
}

const textOf = html => html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&apos;/g, '\'').replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ').trim();

const HTML_BLOCK = /<(p|div|h[1-6]|li)\b[^>]*>([\s\S]*?)<\/\1>/gi;

/** The HTML without the blocks whose words are the courtesies taken off the text; null if one is not found. */
function stripHtmlBlocks(html, removed) {
    let out = html;
    for (const sentence of removed) {
        const wanted = sentence.replace(/\s+/g, ' ').trim();
        const match = [...out.matchAll(HTML_BLOCK)].find(m => textOf(m[2]) === wanted);
        if (!match)
            return null;
        out = out.slice(0, match.index) + out.slice(match.index + match[0].length);
    }
    return out;
}

/** The paragraphs `stripPleasantries` took off, top and bottom. */
function removedParts(text, kept) {
    const all = text.trim().split(/\n[ \t]*\n/).map(p => p.trim()).filter(Boolean);
    const keptParts = kept.split(/\n[ \t]*\n/).map(p => p.trim()).filter(Boolean);
    const start = all.indexOf(keptParts[0]);
    return [...all.slice(0, start), ...all.slice(start + keptParts.length)].filter(p => !isRule(p));
}

/**
 * An AI answer as it should land in the app `target`.
 * @param {{text: string, html?: string}} item
 * @param {string | undefined} target bundle identifier of the app in front
 * @returns {{text: string, html?: string}}
 */
export function tidyAiAnswer(item, target) {
    const text = stripPleasantries(item.text);
    const changed = text !== item.text;
    if (item.html) {
        if (!changed)
            return {text, html: item.html};
        const html = stripHtmlBlocks(item.html, removedParts(item.text, text));
        return html === null ? {text} : {text, html};
    }
    if (wantsMarkdown(target) || !looksMarkdown(text))
        return {text};
    return {text: markdownToPlain(text), html: markdownToHtml(text)};
}
