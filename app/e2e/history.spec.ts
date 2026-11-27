import {expect, test} from '@playwright/test';

import {copy, focused, item, notes, recorded, rows, safari, start, status} from './helpers';

test('copies show newest first, with the app they came from', async ({page}) => {
    await start(page);
    await copy(page, {text: 'first copy', app: notes}, {text: 'second copy', app: safari});
    await expect(rows(page)).toHaveCount(2);
    await expect(rows(page).first()).toContainText('second copy');
    await expect(rows(page).first().locator('.detail')).toContainText('Safari');
    await expect(page.getByText('100% local')).toHaveCount(0);
});

test('Enter pastes the focused item, which wears the pastille', async ({page}) => {
    await start(page);
    await copy(page, {text: 'alpha'}, {text: 'beta'});
    await page.keyboard.press('ArrowDown');
    await expect(focused(page)).toContainText('alpha');
    await expect(focused(page).locator('.pastille')).toBeVisible();
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await recorded(page)).pasted.map(p => p.text)).toEqual(['alpha']);
});

test('the numbered shortcut pastes directly', async ({page}) => {
    await start(page);
    await copy(page, {text: 'one'}, {text: 'two'}, {text: 'three'});
    await page.keyboard.press('ControlOrMeta+2');
    await expect.poll(async () => (await recorded(page)).pasted.map(p => p.text)).toEqual(['two']);
});

test('search forgives a typo; app: keeps one source; the kind filter is one control', async ({page}) => {
    await start(page);
    await copy(page,
        {text: 'invoice march', app: notes},
        {text: 'https://example.org/page', app: safari},
        {text: 'invoice april', app: safari});
    await page.getByRole('searchbox').fill('invoce');
    await expect(rows(page)).toHaveCount(2);
    await page.getByRole('searchbox').fill('app:safari');
    await expect(rows(page)).toHaveCount(2);
    await page.getByRole('searchbox').fill('');
    await page.getByLabel('Kind').selectOption('link');
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText('example.org');
});

test('kept items stay on top, under their own heading', async ({page}) => {
    const now = Date.now();
    await start(page, {state: {items: [item('recent', now), item('kept one', now - 86_400_000 * 3, {starred: true})]}});
    await expect(page.locator('.section').first()).toHaveText('Kept');
    await expect(rows(page).first()).toContainText('kept one');
});

test('the status line gives one tip at a time and names ⌘K', async ({page}) => {
    await start(page);
    await copy(page, {text: 'hello'});
    await expect(status(page)).toContainText('Tip');
    await expect(page.locator('footer')).toContainText('Actions');
});

test('a search link opens the palette on that search', async ({page}) => {
    await start(page);
    await copy(page, {text: 'facture 42'}, {text: 'other'});
    await page.evaluate(() => window.pastille.search('facture'));
    await expect(page.getByRole('searchbox')).toHaveValue('facture');
    await expect(rows(page)).toHaveCount(1);
});

test('each opening starts fresh: empty search, History, first copy', async ({page}) => {
    await start(page);
    await copy(page, {text: 'first'}, {text: 'second'});
    await page.getByRole('searchbox').fill('first');
    await page.getByRole('tab', {name: 'Boards'}).click();
    await page.evaluate(() => window.pastille.open());
    await expect(page.getByRole('searchbox')).toHaveValue('');
    await expect(page.getByRole('tab', {name: 'History'})).toHaveAttribute('aria-selected', 'true');
    await expect(rows(page)).toHaveCount(2);
});
