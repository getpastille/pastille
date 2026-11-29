import {expect, test} from '@playwright/test';

import {copy, item, recorded, rows, safari, settings, start, status} from './helpers';

test('copies the Rust side ignored are counted where you can see them', async ({page}) => {
    await start(page);
    await copy(page, {text: 'visible'});
    await page.evaluate(() => window.pastille.ignored('secret'));
    await page.evaluate(() => window.pastille.ignored('secret'));
    await expect(status(page)).toContainText('2 passwords ignored today');
});

test('an app is excluded from one of its copies, and allowed again from the settings', async ({page}) => {
    await start(page);
    await copy(page, {text: 'from safari', app: safari});
    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.type('keep nothing');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await settings(page)).excludedApps.map(a => a.bundle)).toEqual(['com.apple.Safari']);
    await page.keyboard.press('ControlOrMeta+,');
    await page.getByRole('button', {name: 'Keep copies from Safari again'}).click();
    await expect.poll(async () => (await settings(page)).excludedApps).toEqual([]);
});

test('old copies go after the chosen time; a kept one stays, as a favourite', async ({page}) => {
    const now = Date.now();
    const old = now - 3 * 86_400_000;
    await start(page, {
        settings: {keepDays: 1},
        state: {items: [item('fresh', now), item('stale', old), item('kept old', old, {starred: true})]},
    });
    await expect(rows(page)).toHaveCount(1);
    await expect(page.locator('.row', {hasText: 'stale'})).toHaveCount(0);
    await page.getByRole('tab', {name: 'Favorites'}).click();
    await expect(rows(page).first()).toContainText('kept old');
});

test('a secret is forgotten after an hour', async ({page}) => {
    const now = Date.now();
    await start(page, {state: {items: [item('sk-live-0123456789abcdef0123456789abcdef', now - 2 * 3_600_000), item('normal', now)]}});
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText('normal');
});

test('without the Accessibility permission, Enter explains why and opens the right setting', async ({page}) => {
    await start(page, {trusted: false});
    await copy(page, {text: 'needs permission'});
    await page.keyboard.press('Enter');
    const card = page.getByRole('dialog', {name: 'Allow pasting'});
    await expect(card).toBeVisible();
    await card.getByRole('button', {name: 'Open Settings'}).click();
    await expect.poll(async () => (await recorded(page)).openedSettings).toBe(1);
    await page.evaluate(() => window.pastille.setTrusted(true));
    await expect(card).toHaveCount(0, {timeout: 5000});
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await recorded(page)).pasted.length).toBe(1);
});

test('the permission card offers to copy instead', async ({page}) => {
    await start(page, {trusted: false});
    await copy(page, {text: 'copy instead'});
    await page.keyboard.press('Enter');
    await page.getByRole('button', {name: 'Copy only'}).click();
    await expect.poll(async () => (await recorded(page)).copied.map(c => c.text)).toEqual(['copy instead']);
});
