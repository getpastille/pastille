import {test} from 'node:test';
import assert from 'node:assert/strict';

import {words} from '../src/i18n.ts';
import {rowDetail, rowTitle} from '../src/rowtext.ts';
import type {Item} from '../src/types';

const w = words('en');
const s = {hideSecrets: true};
const filler = ' Une phrase de remplissage qui allonge la copie.'.repeat(8);
const item = (over: Partial<Item>): Item => ({id: 'a', kind: 'text', text: 'x', hash: 'h', createdAt: Date.now(), ...over});

test('rowTitle: a title an earlier version had the model write is no longer shown', () => {
    assert.match(rowTitle(item({text: `Bonjour Louis,${filler}`, title: 'Devis refonte'}), s, w), /^Bonjour Louis, Une phrase/);
});

test('rowTitle: the rules name a long copy', () => {
    assert.equal(rowTitle(item({text: `Bonjour,\nObjet : Devis refonte du site\n${filler}`}), s, w), 'Devis refonte du site');
});

test('rowTitle: a long copy nothing names keeps its first words', () => {
    assert.match(rowTitle(item({text: `Bonjour Louis,${filler}`}), s, w), /^Bonjour Louis, Une phrase/);
});

test('rowTitle: a short copy shows itself, and a secret stays masked whatever its title', () => {
    assert.equal(rowTitle(item({text: 'court', title: 'Ignoré'}), s, w), 'court');
    const key = `-----BEGIN RSA PRIVATE KEY-----\n${'MIIEowIBAAKCAQEA0Z3VS5JJcds3xfn/ygWyF8PbnGy0AHB7MaMxq\n'.repeat(8)}-----END RSA PRIVATE KEY-----`;
    assert.match(rowTitle(item({kind: 'code', text: key, title: 'Clé'}), s, w), /••••/);
});

test('rowDetail counts the hidden characters', () => {
    const tag = (c: string) => String.fromCodePoint(0xE0000 + c.codePointAt(0)!);
    assert.match(rowDetail(item({text: `Hello${tag('h')}${tag('i')}`}), s, w), /2 hidden characters/);
    assert.match(rowDetail(item({text: 'pay​pal'}), s, w), /1 hidden character\b/);
    assert.doesNotMatch(rowDetail(item({text: 'Hello'}), s, w), /hidden/);
});
