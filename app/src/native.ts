// SPDX-License-Identifier: MIT
// The palette's only way to the system it runs on: commands it asks, events it is told.
// Each native app (AppKit with JavaScriptCore on macOS, GNOME Shell with GJS on Linux) gives the
// palette's code a `__native` object before it runs; the end-to-end tests give it a fake one.

/** What the native side provides. `invoke` answers with JSON, now or later. */
export interface NativeBridge {
    invoke(command: string, argsJson: string, resolve: (json?: string) => void, reject: (message: string) => void): void;
}

interface Event<T> {
    event: string;
    payload: T;
}

type Handler<T> = (event: Event<T>) => void;

const bridge = (): NativeBridge => {
    const native = (globalThis as {__native?: NativeBridge}).__native;
    if (!native) throw new Error('pastille: no native side');
    return native;
};

/** Runs a command of the native side (load_state, paste, ocr…) and resolves with its answer. */
export function invoke<T = unknown>(command: string, args: Record<string, unknown> = {}): Promise<T> {
    return new Promise((resolve, reject) => {
        bridge().invoke(command, JSON.stringify(args),
            json => resolve((json === undefined || json === '' ? null : JSON.parse(json)) as T),
            message => reject(new Error(message)));
    });
}

const listeners = new Map<string, Set<Handler<unknown>>>();

/** Listens to an event of the native side (clips, opened, search…). Returns how to stop. */
export async function listen<T = unknown>(name: string, handler: Handler<T>): Promise<() => void> {
    const set = listeners.get(name) ?? new Set();
    set.add(handler as Handler<unknown>);
    listeners.set(name, set);
    return () => set.delete(handler as Handler<unknown>);
}

/** Called by the native side: delivers one event to whoever listens to it. */
export function dispatch(name: string, payload: unknown = null): void {
    for (const handler of listeners.get(name) ?? []) handler({event: name, payload});
}

/** Images are drawn by the native side from their path; nothing to convert. */
export const imageSrc = (path: string): string => path;
