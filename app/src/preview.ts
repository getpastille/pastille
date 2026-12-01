// SPDX-License-Identifier: MIT
// What ⌘Y shows of a copy, by its type: a text as written, code coloured, a colour as a colour, a
// link with its site, an image, files by name. Pure: the web, macOS and GNOME palettes draw it.

import {type CodeMark, highlight} from '@pastille/core/highlight';
import {recognize} from '@pastille/core/recognize';
import {hiddenChars} from '@pastille/core/shield';

import type {Words} from './i18n.ts';
import {shownImage} from './images.ts';
import type {Item} from './types';

export type Preview =
    | {type: 'text', text: string}
    | {type: 'code', text: string, marks: CodeMark[]}
    | {type: 'colour', colour: string}
    | {type: 'link', url: string, site: string}
    | {type: 'image', path: string}
    | {type: 'file', files: Array<{path: string, name: string, folder: string}>};

/** The text of a copy, with what its hidden characters spell written on top. */
function previewText(item: Item, w: Words): string {
    const {message} = hiddenChars(item.text);
    return message ? `${w('preview.hidden', {message})}\n\n${item.text}` : item.text;
}

function fileOf(path: string): {path: string, name: string, folder: string} {
    const slash = path.lastIndexOf('/');
    return {path, name: path.slice(slash + 1), folder: slash > 0 ? path.slice(0, slash) : '/'};
}

export function previewOf(item: Item, w: Words): Preview {
    const image = shownImage(item);
    if (image) return {type: 'image', path: image};
    if (item.kind === 'file') return {type: 'file', files: (item.files ?? []).map(fileOf)};
    const seen = recognize(item);
    if (seen.swatch) return {type: 'colour', colour: seen.swatch};
    const site = seen.domain ?? seen.email;
    if (site) return {type: 'link', url: item.text.trim(), site};
    const text = previewText(item, w);
    // A hidden message is read first: its warning is not code to colour.
    return item.kind === 'code' && text === item.text ? {type: 'code', text, marks: highlight(text)} : {type: 'text', text};
}
