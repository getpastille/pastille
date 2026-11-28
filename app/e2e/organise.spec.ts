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

test('bursts of copies from one app fold into a group and unfold with →', async ({page}) => {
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
});

test('a paste shows a check in the menu bar', async ({page}) => {
    await start(page);
    await copy(page, {text: 'done'});
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await recorded(page)).tray.some(t => t.pasted === true)).toBe(true);
});

test('PAS-128: on Boards, → and ← switch boards; ⌘K goes to one by name', async ({page}) => {
    await start(page, {state: {boards: [
        {id: 'favoris', name: 'Favoris', items: [{id: 'f', kind: 'text', text: 'in favourites', hash: 'f', createdAt: 1}]},
        {id: 'work', name: 'Work', items: [{id: 'w', kind: 'text', text: 'in work', hash: 'w', createdAt: 1}]},
        {id: 'home', name: 'Home', items: [{id: 'h', kind: 'text', text: 'at home', hash: 'h', createdAt: 1}]},
    ]}});
    const board = page.getByLabel('Board', {exact: true}).locator('option:checked');
    await page.keyboard.press('Tab');
    await expect(board).toHaveText('Favorites');
    await page.keyboard.press('ArrowRight');
    await expect(board).toHaveText('Work');
    await expect(rows(page).first()).toContainText('in work');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(board).toHaveText('Home', {timeout: 2000});
    await page.keyboard.press('Tab');
    await page.keyboard.press('ControlOrMeta+k');
    await page.getByRole('dialog', {name: 'Actions'}).getByRole('textbox').fill('go to');
    await page.keyboard.press('Enter');
    const picker = page.getByRole('dialog', {name: 'Go to a board'});
    await picker.getByRole('textbox').fill('wor');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('tab', {name: 'Boards'})).toHaveAttribute('aria-selected', 'true');
    await expect(board).toHaveText('Work');
});
