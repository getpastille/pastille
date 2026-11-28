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

test('every one of the first nine copies shows its ⌘ number, without hovering', async ({page}) => {
    await start(page);
    await copy(page, ...Array.from({length: 11}, (_, i) => ({text: `copy ${i}`})));
    await page.mouse.move(0, 0);
    const numbers = page.locator('kbd.num');
    await expect(numbers).toHaveCount(9);
    for (let i = 0; i < 9; i++)
        await expect(numbers.nth(i)).toHaveCSS('opacity', '1');
});

test('the numbered shortcut pastes directly', async ({page}) => {
    await start(page);
    await copy(page, {text: 'one'}, {text: 'two'}, {text: 'three'});
    await page.keyboard.press('ControlOrMeta+2');
    await expect.poll(async () => (await recorded(page)).pasted.map(p => p.text)).toEqual(['two']);
});

test('search forgives a typo; app: keeps one source; type: keeps one kind', async ({page}) => {
    await start(page);
    await copy(page,
        {text: 'invoice march', app: notes},
        {text: 'https://example.org/page', app: safari},
        {text: 'invoice april', app: safari});
    await page.getByRole('searchbox').fill('invoce');
    await expect(rows(page)).toHaveCount(2);
    await page.getByRole('searchbox').fill('app:safari');
    await expect(rows(page)).toHaveCount(2);
    await page.getByRole('searchbox').fill('type:link');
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

test('copies made while the palette slept show up when it wakes, at the time they were made', async ({page}) => {
    await page.addInitScript(() => {
        (window as unknown as {seedInbox: unknown[]}).seedInbox = [
            {kind: 'text', text: 'copied while asleep', hash: 'h-asleep', copiedAt: Date.now() - 10 * 60_000},
        ];
    });
    await start(page);
    await expect(rows(page).first()).toContainText('copied while asleep');
    await expect(rows(page).first().locator('.detail')).toContainText('10 min');
    await copy(page, {text: 'copied awake'});
    await expect(rows(page).first()).toContainText('copied awake');
    await expect.poll(() => page.evaluate(() => window.pastille.fake.inbox.length)).toBe(0);
    expect((await recorded(page)).ready).toBe(1);
});
