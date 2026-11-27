// SPDX-License-Identifier: GPL-2.0-or-later
// Small DOM helper: text goes through text nodes only, so a copied text can never inject HTML.

type Child = Node | string | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(
    tag: K, props: Record<string, unknown> = {}, ...children: Child[]
): HTMLElementTagNameMap[K] {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
        if (key.startsWith('on') && typeof value === 'function')
            el.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
        else if (key === 'class')
            el.className = String(value);
        else if (value !== undefined && value !== false)
            el.setAttribute(key, value === true ? '' : String(value));
    }
    for (const child of children) {
        if (child)
            el.append(typeof child === 'string' ? document.createTextNode(child) : child);
    }
    return el;
}

/** Inline SVG icons: no icon font to load. */
const PATHS: Record<string, string> = {
    text: 'M4 6h16M4 12h16M4 18h10',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    code: 'M8 8l-4 4 4 4M16 8l4 4-4 4',
    file: 'M6 3h8l4 4v14H6zM14 3v4h4',
    image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
    star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z',
    pin: 'M9 3h6l-1 6 3 3H7l3-3zM12 12v9',
    plus: 'M12 5v14M5 12h14',
    trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
    stack: 'M4 7h16M4 12h16M4 17h16',
    chevron: 'M9 6l6 6-6 6',
    check: 'M5 12l5 5L20 7',
    command: 'M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z',
};

export function icon(name: string, size = 16): SVGSVGElement {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', PATHS[name] ?? PATHS.text);
    svg.append(path);
    return svg;
}
