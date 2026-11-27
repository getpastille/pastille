import {expect, test} from '@playwright/test';

import {copy, recorded, rows, settings, start} from './helpers';

const CAPTURE_APP = {name: 'Capture', bundle: 'io.github.perloudo.clipdeck.capture'};
const captured = {
    kind: 'text' as const, text: 'Le montant total\ns’élève à 42 €.', imagePath: '/data/images/cap.png',
    capture: true, app: CAPTURE_APP,
};

test('a capture lands on top, above the copy made before; ↵ pastes its text rejoined', async ({page}) => {
    await start(page);
    await copy(page, {text: '12 rue des Lilas, Lyon'}, captured);
    await expect(rows(page).first()).toContainText('Le montant total');
    await expect(rows(page).nth(1)).toContainText('12 rue des Lilas');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await recorded(page)).pasted.at(-1)).toEqual({text: 'Le montant total s’élève à 42 €.'});
});

test('⌥↵ pastes the lines as read; ⌘K pastes the image of the capture', async ({page}) => {
    await start(page);
    await copy(page, captured);
    await page.keyboard.press('Alt+Enter');
    await expect.poll(async () => (await recorded(page)).pasted.at(-1)?.text).toBe(captured.text);
    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.type('image');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await recorded(page)).pasted.at(-1)).toEqual({text: '', imagePath: '/data/images/cap.png'});
});

test('⌘K pastes the text read in an image', async ({page}) => {
    await start(page, {state: {items: [{
        id: 'i', kind: 'image', text: '', hash: 'i', createdAt: Date.now(), imagePath: '/data/images/i.png', ocrText: 'Q3\n4,2 M€',
    }]}});
    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.type('text');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await recorded(page)).pasted.at(-1)).toEqual({text: 'Q3\n4,2 M€'});
});

test('the capture shortcut is chosen in the settings and a taken one is reported', async ({page}) => {
    await start(page, {captureTaken: true});
    await page.keyboard.press('ControlOrMeta+,');
    const dialog = page.getByRole('dialog', {name: 'Settings'});
    await expect(dialog.getByLabel('Open Pastille')).toHaveValue('Cmd+P');
    await expect(dialog.getByLabel('Capture text')).toHaveValue('Cmd+Shift+2');
    await expect(dialog).toContainText('is used by another app');
    await dialog.getByLabel('Capture text').selectOption('Cmd+Alt+2');
    await expect.poll(async () => (await settings(page)).captureShortcut).toBe('Cmd+Alt+2');
});

test('without the Screen Recording permission, the palette explains it and opens the settings', async ({page}) => {
    await start(page);
    await page.evaluate(() => window.pastille.needsScreenRecording());
    const card = page.getByRole('dialog', {name: 'Allow screen reading'});
    await expect(card).toBeVisible();
    await expect(card).toContainText('Screen Recording');
    await card.getByRole('button', {name: 'Open Settings'}).click();
    await expect.poll(async () => (await recorded(page)).openedScreenSettings).toBe(1);
});
