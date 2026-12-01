// SPDX-License-Identifier: MIT
// Copies pasted one by one, as someone fills a form from a mail: ⇧↵ pastes the first, then each
// ⌘V in the app pastes the next; the queue ends by itself.
import {expect, test} from '@playwright/test';

import {copy, recorded, start} from './helpers';

const pasteKey = (page: import('@playwright/test').Page) => page.evaluate(() => window.pastille.pasteKey());

test('⇧↵ pastes a range in the order it was copied; each ⌘V pastes the next, then ⌘V is the app’s again', async ({page}) => {
    await start(page);
    await copy(page, {text: 'Martin'}, {text: 'Léa'}, {text: 'lea@exemple.fr'});
    await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Shift+ArrowDown');
    await page.keyboard.press('Shift+Enter');

    await expect.poll(async () => (await recorded(page)).pasted.map(c => c.text)).toEqual(['Martin']);
    await expect.poll(async () => (await recorded(page)).pasteKey).toEqual([true]);
    await expect.poll(async () => (await recorded(page)).tray.at(-1)).toEqual({queue: '1/3'});

    // The next copy waits on the clipboard; ⌘V only presses the key.
    await expect.poll(async () => (await recorded(page)).copied.at(-1)?.text).toBe('Léa');
    await pasteKey(page);
    await expect.poll(async () => (await recorded(page)).pressed).toBe(1);
    await expect.poll(async () => (await recorded(page)).tray.at(-1)).toEqual({queue: '2/3'});

    await expect.poll(async () => (await recorded(page)).copied.at(-1)?.text).toBe('lea@exemple.fr');
    await pasteKey(page);
    await expect.poll(async () => (await recorded(page)).pressed).toBe(2);
    await expect.poll(async () => (await recorded(page)).pasteKey).toEqual([true, false]);
    await expect.poll(async () => (await recorded(page)).tray.at(-1)).toEqual({queue: '3/3 ✓'});
    await expect.poll(async () => (await recorded(page)).tray.at(-1), {timeout: 5000}).toEqual({queue: null});
});

test('a copy made meanwhile ends the queue', async ({page}) => {
    await start(page);
    await copy(page, {text: 'a'}, {text: 'b'}, {text: 'c'});
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Shift+Enter');
    await expect.poll(async () => (await recorded(page)).pasteKey).toEqual([true]);
    await copy(page, {text: 'a note'});
    await expect.poll(async () => (await recorded(page)).pasteKey).toEqual([true, false]);
    await expect.poll(async () => (await recorded(page)).tray.at(-1)).toEqual({queue: '1/3 · stopped, new copy'});
    await pasteKey(page);
    expect((await recorded(page)).pasted.map(c => c.text)).toEqual(['a']);
});

test('⌘K offers to paste the selection one by one, with its shortcut', async ({page}) => {
    await start(page);
    await copy(page, {text: 'b'}, {text: 'a'});
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('ControlOrMeta+k');
    const action = page.getByRole('dialog', {name: 'Actions'}).getByText('Paste the 2 one by one');
    await expect(action).toBeVisible();
    await action.click();
    await expect.poll(async () => (await recorded(page)).pasted.map(c => c.text)).toEqual(['b']);
});
