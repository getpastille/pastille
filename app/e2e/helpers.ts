import {expect, type Page} from '@playwright/test';

import type {Clip, Settings, State} from '../src/types';

export interface Seed {
    state?: Partial<State>;
    settings?: Partial<Settings>;
    trusted?: boolean;
    /** The app in front when pasting (bundle identifier). */
    target?: string;
    /** What the fake on-device model answers; absent, the Mac has no Apple Intelligence. */
    title?: string;
    /** How many first title requests the fake model cannot answer now (it answers null). */
    titleFailures?: number;
}

/** Opens the palette with an optional saved state and settings, as the Rust side would hand them over. */
export async function start(page: Page, seed: Seed = {}): Promise<void> {
    await page.addInitScript(s => { (window as unknown as {seed: unknown}).seed = s; }, seed);
    await page.goto('/e2e/index.html');
    await expect(page.getByRole('searchbox')).toBeVisible();
}

export async function copy(page: Page, ...clips: Array<Partial<Clip>>): Promise<void> {
    for (const clip of clips)
        await page.evaluate(c => window.pastille.copy(c), clip);
}

export const safari = {name: 'Safari', bundle: 'com.apple.Safari'};
export const notes = {name: 'Notes', bundle: 'com.apple.Notes'};

export function recorded(page: Page) {
    return page.evaluate(() => window.pastille.fake.recorded);
}

export function settings(page: Page) {
    return page.evaluate(() => window.pastille.fake.settings);
}

export const rows = (page: Page) => page.locator('.row');
export const focused = (page: Page) => page.locator('.row.focused');
export const status = (page: Page) => page.locator('#status');

export function item(text: string, createdAt: number, extra: Record<string, unknown> = {}) {
    return {id: `id-${text}`, kind: 'text', text, hash: `hash-${text}`, createdAt, ...extra};
}
