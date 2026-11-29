// The polyfill must agree with the platform's URL on everything the core does with a link.
import {test} from 'node:test';
import assert from 'node:assert/strict';

import {LiteURL} from '../url-polyfill.js';

const LINKS = [
    'https://shop.example/item?id=7&utm_source=news&fbclid=abc',
    'https://shop.example?utm_source=x',
    'https://WWW.Example.com:8080/a/b?q=caf%C3%A9&utm_medium=mail#top',
    'http://user:pw@host.example/p?x=1+2&y=a%2Cb&gclid=9',
    'https://example.com/search?q=hello world&utm_campaign=c',
    'https://example.com/?a=1&a=2&utm_term=t',
    'https://example.com/path?only=1',
    'https://example.com',
];

function clean(Impl, text) {
    const url = new Impl(text);
    for (const k of [...url.searchParams.keys()])
        if (/^(utm_|fbclid|gclid)/.test(k)) url.searchParams.delete(k);
    if (![...url.searchParams.keys()].length) url.search = '';
    return [url.hostname, url.toString()];
}

test('the polyfill cleans and names links exactly as the platform URL does', () => {
    for (const link of LINKS)
        assert.deepEqual(clean(LiteURL, link), clean(URL, link), link);
});

test('what the platform refuses, the polyfill refuses', () => {
    for (const bad of ['not a url', 'https://', '://x'])
        assert.throws(() => new LiteURL(bad), TypeError, bad);
});
