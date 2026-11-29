// SPDX-License-Identifier: MIT
// Stands in for @tauri-apps/api/event in the native macOS app: Swift sends events through
// PastilleHost.emit, the palette listens as it does under Tauri.

const listeners = new Map();

export async function listen(name, handler) {
    const set = listeners.get(name) ?? new Set();
    set.add(handler);
    listeners.set(name, set);
    return () => set.delete(handler);
}

export function dispatch(name, payload) {
    for (const handler of listeners.get(name) ?? []) handler({event: name, payload});
}
