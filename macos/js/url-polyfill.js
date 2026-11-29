// SPDX-License-Identifier: MIT
// JavaScriptCore without a web page has no URL. The core needs one for links: their host name, and
// their query to remove tracking parameters. This is the WHATWG URL for http(s) links only, enough
// for that, and checked against the platform's URL by macos/js/test/url-polyfill.test.js.

const DEFAULT_PORTS = {'http:': '80', 'https:': '443'};
const LINK = /^([a-z][a-z0-9+.-]*:)\/\/([^/?#]*)([^?#]*)(\?[^#]*)?(#.*)?$/i;

// Percent-encode sets of the URL standard, for what a link's parts may hold.
const C0_CONTROL = c => c <= 0x1f || c > 0x7e;
const FRAGMENT = c => C0_CONTROL(c) || [0x20, 0x22, 0x3c, 0x3e, 0x60].includes(c);
const SPECIAL_QUERY = c => C0_CONTROL(c) || [0x20, 0x22, 0x23, 0x3c, 0x3e, 0x27].includes(c);
const PATH = c => FRAGMENT(c) || [0x23, 0x3f, 0x7b, 0x7d].includes(c);
const FORM_KEEP = /[A-Za-z0-9*\-._]/;

function encode(text, inSet) {
    let out = '';
    for (const ch of text) {
        const code = ch.codePointAt(0);
        out += code < 0x80 && !inSet(code) ? ch
            : [...new TextEncoderLite().encode(ch)].map(b => `%${b.toString(16).toUpperCase().padStart(2, '0')}`).join('');
    }
    return out;
}

/** UTF-8 bytes of a string (JavaScriptCore has no TextEncoder either). */
class TextEncoderLite {
    encode(s) {
        return [...unescape(encodeURIComponent(s))].map(c => c.charCodeAt(0));
    }
}

function formDecode(s) {
    try {
        return decodeURIComponent(s.replace(/\+/g, ' '));
    } catch {
        return s;
    }
}

function formEncode(s) {
    let out = '';
    for (const ch of s)
        out += ch === ' ' ? '+' : FORM_KEEP.test(ch) ? ch : encodeURIComponent(ch).replace(/[!'()~]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    return out;
}

export class LiteSearchParams {
    constructor(query, onChange) {
        this.list = query ? query.split('&').filter(Boolean).map(pair => {
            const at = pair.indexOf('=');
            return at < 0 ? [formDecode(pair), ''] : [formDecode(pair.slice(0, at)), formDecode(pair.slice(at + 1))];
        }) : [];
        this.onChange = onChange;
    }

    keys() {
        return this.list.map(([k]) => k)[Symbol.iterator]();
    }

    get(name) {
        return this.list.find(([k]) => k === name)?.[1] ?? null;
    }

    delete(name) {
        this.list = this.list.filter(([k]) => k !== name);
        this.onChange(this.toString());
    }

    toString() {
        return this.list.map(([k, v]) => `${formEncode(k)}=${formEncode(v)}`).join('&');
    }
}

export class LiteURL {
    constructor(input) {
        const m = LINK.exec(String(input).trim());
        const protocol = m?.[1].toLowerCase();
        const authority = m?.[2] ?? '';
        if (!m || !(protocol in DEFAULT_PORTS) || !authority)
            throw new TypeError(`Invalid URL: ${input}`);
        const at = authority.lastIndexOf('@');
        this.userinfo = at < 0 ? '' : authority.slice(0, at + 1);
        const [host, port = ''] = authority.slice(at + 1).toLowerCase().split(':');
        if (!host)
            throw new TypeError(`Invalid URL: ${input}`);
        this.protocol = protocol;
        this.hostname = host;
        this.port = port === DEFAULT_PORTS[protocol] ? '' : port;
        this.pathname = encode(m[3] || '/', PATH);
        this.query = m[4] ? encode(m[4].slice(1), SPECIAL_QUERY) : null;
        this.hash = m[5] ? `#${encode(m[5].slice(1), FRAGMENT)}` : '';
        this.searchParams = new LiteSearchParams(this.query ?? '', q => { this.query = q || null; });
    }

    get search() {
        return this.query ? `?${this.query}` : '';
    }

    set search(value) {
        const q = String(value).replace(/^\?/, '');
        this.query = q ? encode(q, SPECIAL_QUERY) : null;
        this.searchParams = new LiteSearchParams(this.query ?? '', next => { this.query = next || null; });
    }

    toString() {
        const port = this.port ? `:${this.port}` : '';
        return `${this.protocol}//${this.userinfo}${this.hostname}${port}${this.pathname}${this.search}${this.hash}`;
    }
}

if (typeof globalThis.URL === 'undefined')
    globalThis.URL = LiteURL;
