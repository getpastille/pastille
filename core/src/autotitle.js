// SPDX-License-Identifier: MIT
// A few words that name a long copy in the list, found by rules: the subject of a mail, a heading,
// the function a piece of code defines, the shape of some JSON, the error a trace ends with.
// When no rule finds one, the app may ask the on-device model (Apple Intelligence), if there is one.

import {looksSecret} from './secrets.js';

const MIN_LENGTH = 280;
const MIN_LINES = 5;
export const MAX_TITLE = 60;

const lines = text => text.split('\n').map(l => l.trim()).filter(Boolean);

/** Whether a copy is long enough that its first words no longer say what it is. */
export function needsTitle(item) {
    if (item.kind !== 'text' && item.kind !== 'code')
        return false;
    const text = (item.text ?? '').trim();
    return text.length >= MIN_LENGTH || lines(text).length >= MIN_LINES;
}

const shorten = s => {
    const t = s.replace(/\s+/g, ' ').trim();
    return t.length > MAX_TITLE ? `${t.slice(0, MAX_TITLE - 1)}…` : t;
};
const unmark = s => s.replace(/\*\*|__|`/g, '').replace(/^#+\s*/, '');

function subject(text) {
    const m = lines(text).slice(0, 6).map(l => l.match(/^(?:objet|subject|sujet)\s*:\s*(.+)$/i)).find(Boolean);
    return m ? m[1] : null;
}

function heading(text) {
    const m = lines(text).slice(0, 3).map(l => l.match(/^#{1,6}\s+(.+)$/)).find(Boolean);
    return m ? unmark(m[1]) : null;
}

const KEYS_SHOWN = 3;
const keyList = obj => {
    const keys = Object.keys(obj);
    return keys.length > KEYS_SHOWN ? `${keys.slice(0, KEYS_SHOWN).join(', ')}, …` : keys.join(', ');
};
const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v);

function json(text) {
    const t = text.trim();
    if (!/^[[{]/.test(t))
        return null;
    let value;
    try {
        value = JSON.parse(t);
    } catch {
        return null;
    }
    if (isObject(value))
        return `{ ${keyList(value)} }`;
    if (Array.isArray(value) && value.length && isObject(value[0]))
        return `[ ${value.length} × { ${keyList(value[0])} } ]`;
    return null;
}

const ERROR_LINE = /^(?:[\w.$]+\.)?\w*(?:Error|Exception)\b(?::.*)?$/;

function error(text) {
    const all = lines(text);
    if (!all.some(l => /^Traceback\b|^\s*at\s+\S+\s*\(|^Exception in thread|^\w*(?:Error|Exception)\b/.test(l)))
        return null;
    const found = all.filter(l => ERROR_LINE.test(l));
    return found.length ? found[found.length - 1] : null;
}

const CALLABLE = /^(?:export\s+)?(?:default\s+)?(?:public\s+|private\s+|internal\s+|static\s+|async\s+|override\s+|@\w+\s+)*(?:function\*?|def|func|fn)\s+([A-Za-z_$][\w$]*)/;
const TYPE = /^(?:export\s+)?(?:default\s+)?(?:public\s+|private\s+|internal\s+|final\s+|abstract\s+|open\s+)*(class|struct|interface|enum|protocol|trait|actor)\s+([A-Za-z_$][\w$]*)/;
const ARROW = /^(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s+)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/;

function declaration(text) {
    for (const line of lines(text)) {
        const callable = line.match(CALLABLE) ?? line.match(ARROW);
        if (callable)
            return `${callable[1]}()`;
        const type = line.match(TYPE);
        if (type)
            return `${type[1]} ${type[2]}`;
    }
    return null;
}

function sql(text) {
    const verb = text.trim().match(/^(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|WITH)\b/i);
    if (!verb)
        return null;
    const table = text.match(/\b(?:FROM|INTO|UPDATE|TABLE)\s+([\w."]+)/i);
    return table ? `${verb[1].toUpperCase()} ${table[1].replace(/"/g, '')}` : null;
}

const RULES = [subject, heading, json, error, sql, declaration];

/** The title rules find for a long copy, or null; short copies need none. */
export function ruleTitle(item) {
    if (!needsTitle(item))
        return null;
    const rules = item.kind === 'code' ? RULES : [subject, heading];
    for (const rule of rules) {
        const found = rule(item.text);
        if (found && found.trim())
            return shorten(found);
    }
    return null;
}

const MAX_MODEL_WORDS = 12;

/**
 * What the model wrote, made fit for a row: its first line, without Markdown, a "Title:" label,
 * quotes or a final period, shortened. Empty when it is nothing like a title (blank, or a sentence too long).
 */
export function cleanModelTitle(raw) {
    const line = String(raw ?? '').split('\n').map(l => l.trim()).find(Boolean) ?? '';
    const bare = unmark(line).replace(/^(?:titre|title)\s*:\s*/i, '').replace(/^[«"'“‘\s]+|[»"'”’\s]+$/g, '').replace(/[.。]+$/, '').trim();
    if (!bare || bare.split(/\s+/).length > MAX_MODEL_WORDS)
        return '';
    return shorten(bare);
}

/**
 * The title to keep from the model's answer. null means it could not answer now (not ready,
 * too many requests, too slow): the copy keeps no title and is asked again later. Any string is
 * an answer, cleaned; an empty one marks the copy asked, so it is not asked again.
 */
export function titleFromModel(raw) {
    return raw == null ? undefined : cleanModelTitle(raw);
}

/**
 * Whether to ask the on-device model for a title: a long copy that no rule names, that is not a
 * secret, and that was never asked about (an empty title means it was, and found nothing).
 */
export function wantsModelTitle(item) {
    return item.title === undefined && needsTitle(item) && ruleTitle(item) === null && !looksSecret(item.text);
}
