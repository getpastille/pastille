import {expect, test} from '@playwright/test';

import {copy, recorded, rows, safari, start} from './helpers';

test('⌘T asks which board, can create one, and pins there', async ({page}) => {
    await start(page);
    await copy(page, {text: 'address to keep'});
    await page.keyboard.press('ControlOrMeta+t');
    const picker = page.getByRole('dialog', {name: 'Choose a board'});
    await expect(picker.getByRole('option', {name: /Favorites/})).toBeVisible();
    await picker.getByRole('textbox').fill('Addresses');
    await page.keyboard.press('Enter');
    await expect(picker).toHaveCount(0);
    await page.getByRole('tab', {name: 'Boards'}).click();
    await expect(page.getByLabel('Board', {exact: true}).locator('option:checked')).toHaveText('Addresses');
    await expect(rows(page).first()).toContainText('address to keep');
});

test('the last board used comes first in the picker', async ({page}) => {
    await start(page);
    await copy(page, {text: 'x1'}, {text: 'x2'});
    await page.keyboard.press('ControlOrMeta+t');
    await page.getByRole('dialog', {name: 'Choose a board'}).getByRole('textbox').fill('Work');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ControlOrMeta+t');
    await expect(page.getByRole('dialog', {name: 'Choose a board'}).getByRole('option').first()).toContainText('Work');
});

test('bursts of copies from one app fold into a group, unfold with →, stack with ⇧↵', async ({page}) => {
    await start(page);
    await copy(page, {text: 'lone', app: {name: 'Mail', bundle: 'com.apple.mail'}},
        {text: 'r1', app: safari}, {text: 'r2', app: safari}, {text: 'r3', app: safari}, {text: 'r4', app: safari});
    const group = page.locator('.burst');
    await expect(group).toContainText('4 copies');
    await expect(rows(page)).toHaveCount(2);
    await page.keyboard.press('ArrowRight');
    await expect(rows(page)).toHaveCount(6);
    await page.keyboard.press('ArrowLeft');
    await expect(rows(page)).toHaveCount(2);
    await page.keyboard.press('Shift+Enter');
    await expect(page.getByRole('tab', {name: /Stack/})).toContainText('4');
    await expect.poll(async () => (await recorded(page)).tray.at(-1)?.stack).toBe(4);
});

test('a paste shows a check in the menu bar', async ({page}) => {
    await start(page);
    await copy(page, {text: 'done'});
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await recorded(page)).tray.some(t => t.pasted === true)).toBe(true);
});
