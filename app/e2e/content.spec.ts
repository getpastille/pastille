import {expect, test} from '@playwright/test';

import {copy, recorded, rows, safari, start} from './helpers';

const lastPasted = async (page: import('@playwright/test').Page) => (await recorded(page)).pasted.at(-1);

test('a link loses its tracking on paste; ⌥↵ pastes the original', async ({page}) => {
    await start(page);
    const url = 'https://shop.example/item?id=7&utm_source=news&fbclid=abc';
    await copy(page, {text: url});
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await lastPasted(page))?.text).toBe('https://shop.example/item?id=7');
    await page.keyboard.press('Alt+Enter');
    await expect.poll(async () => (await lastPasted(page))?.text).toBe(url);
});

test('text copied from a PDF is pasted as one paragraph', async ({page}) => {
    await start(page);
    const pdf = 'The quick brown fox jumps over the lazy dog and keeps run-\nning across the long field while the\nfarmer watches from the porch of the old\nhouse near the river.';
    await copy(page, {text: pdf, app: {name: 'Preview', bundle: 'com.apple.Preview'}});
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await lastPasted(page))?.text).toBe(
        'The quick brown fox jumps over the lazy dog and keeps running across the long field while the farmer watches from the porch of the old house near the river.');
});

test('a secret is masked in the list and pasted intact', async ({page}) => {
    await start(page);
    const key = 'sk-live-4f9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c';
    await copy(page, {text: key});
    await expect(rows(page).first()).not.toContainText('4f9a8b7c');
    await expect(rows(page).first()).toContainText('••••');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await lastPasted(page))?.text).toBe(key);
});

test('a colour shows its swatch; a link shows its domain; files show their names', async ({page}) => {
    await start(page);
    await copy(page,
        {text: '#4f46e5'},
        {text: 'https://github.com/getpastille/pastille/pulls', app: safari},
        {kind: 'file', text: 'report.pdf', files: ['/Users/me/Documents/report.pdf']});
    await expect(page.locator('.swatch')).toHaveCSS('background-color', 'rgb(79, 70, 229)');
    await expect(rows(page).nth(1).locator('.detail')).toContainText('github.com');
    await expect(rows(page).first()).toContainText('report.pdf');
});

test('rich text keeps its formatting on paste; ⌥↵ pastes plain text', async ({page}) => {
    await start(page);
    await copy(page, {text: 'Bold words', html: '<b>Bold</b> words'});
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await lastPasted(page))?.html).toBe('<b>Bold</b> words');
    await page.keyboard.press('Alt+Enter');
    await expect.poll(async () => (await lastPasted(page))?.html).toBeUndefined();
});

test('files copied in the Finder are pasted back as files', async ({page}) => {
    await start(page);
    await copy(page, {kind: 'file', text: 'a.txt, b.txt', files: ['/tmp/a.txt', '/tmp/b.txt']});
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await lastPasted(page))?.files).toEqual(['/tmp/a.txt', '/tmp/b.txt']);
});

test('⌘Y shows the whole item; ⌘E edits it, then ⌘↵ pastes the edit', async ({page}) => {
    await start(page);
    const long = 'line one\nline two\nline three\nline four';
    await copy(page, {text: long});
    await page.keyboard.press('ControlOrMeta+y');
    const preview = page.getByRole('dialog', {name: 'Preview'});
    await expect(preview).toContainText('line four');
    await page.keyboard.press('ControlOrMeta+y');
    await expect(preview).toHaveCount(0);
    await page.keyboard.press('ControlOrMeta+e');
    const editor = page.getByRole('dialog', {name: 'Edit'}).getByRole('textbox');
    await editor.fill('edited text');
    await page.keyboard.press('ControlOrMeta+Enter');
    await expect.poll(async () => (await lastPasted(page))?.text).toBe('edited text');
    await expect(rows(page).first()).toContainText('edited text');
});

test('hovering an image copy shows it larger; leaving the row hides it', async ({page}) => {
    await start(page);
    await copy(page, {text: 'Plain words'}, {kind: 'image', imagePath: '/tmp/pastille/shot.png'});
    const image = rows(page).first();
    const peek = page.locator('.peek');
    await image.hover();
    await expect(peek).toBeVisible();
    await expect(peek.locator('img')).toHaveAttribute('src', (await image.locator('.thumb').getAttribute('src'))!);
    await rows(page).nth(1).hover();
    await expect(peek).toHaveCount(0);
    await image.hover();
    await expect(peek).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await expect(peek).toHaveCount(0);
});

test('an image copy is named after the first line of the text read in it', async ({page}) => {
    await start(page);
    await page.evaluate(() => { window.pastille.fake.ocrText = 'Facture n° 2026-118\nRéglée le 28 novembre'; });
    await copy(page, {kind: 'image', imagePath: '/tmp/pastille/invoice.png'});
    await expect(rows(page).first().locator('.preview')).toHaveText('Facture n° 2026-118');
    await page.getByRole('searchbox').fill('novembre');
    await expect(rows(page)).toHaveCount(1);
});

test('the settings say which engine reads the text of images', async ({page}) => {
    await start(page);
    await page.keyboard.press('ControlOrMeta+,');
    await expect(page.getByRole('dialog', {name: 'Settings'})).toContainText('Read by Apple Vision, on this Mac');
});

test('images already in the history are read once, when the palette starts', async ({page}) => {
    const shot = {id: 'old', kind: 'image', text: '', hash: 'h-old', createdAt: Date.now() - 60_000, imagePath: '/tmp/old.png'};
    const blank = {...shot, id: 'blank', hash: 'h-blank', imagePath: '/tmp/blank.png', ocrText: ''};
    await page.addInitScript(() => { (window as unknown as {seedOcr: string}).seedOcr = 'Old receipt'; });
    await start(page, {state: {items: [shot, blank]}});
    await expect(rows(page).filter({hasText: 'Old receipt'})).toHaveCount(1);
    await expect.poll(() => page.evaluate(() => window.pastille.fake.ocrCalls)).toBe(1);
});
