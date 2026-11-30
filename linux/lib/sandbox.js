// SPDX-License-Identifier: MIT
// The objects the palette's code takes for a browser's globals, inside GNOME Shell: timers on the
// shell's main loop (all removed when the extension stops), a console to the journal, crypto from
// GLib, and `__native`, the palette's way to the backend. None of them is set on the shell's own
// global object: engine/build.sh hands them to the bundle as variables of its own scope.

import GLib from 'gi://GLib';

import {randomBytes} from './random.js';

const hexBytes = hex => Uint8Array.from(hex.match(/../g) ?? [], h => parseInt(h, 16));

/**
 * @param {object} side
 * @param {(command: string, args: object) => Promise<unknown>} side.invoke  answers a command
 * @param {() => void} side.redraw  the palette changed
 * @param {(level: string, message: string) => void} side.log
 */
export function makeSandbox({invoke, redraw, log}) {
    const timers = new Set();

    const addTimer = (fn, ms, repeat, args) => {
        let id = 0;
        id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.max(0, Number(ms) || 0), () => {
            if (!repeat) timers.delete(id);
            try {
                fn(...args);
            } catch (e) {
                log('error', `timer: ${e?.stack ?? e}`);
            }
            return repeat ? GLib.SOURCE_CONTINUE : GLib.SOURCE_REMOVE;
        });
        timers.add(id);
        return id;
    };
    const clearTimer = id => {
        if (id && timers.delete(id)) GLib.source_remove(id);
    };

    const say = level => (...parts) => log(level, parts.map(p => p instanceof Error ? (p.stack ?? p.message) : String(p)).join(' '));

    const sandbox = {
        navigator: {platform: 'Linux'},
        document: {getElementById: () => null, documentElement: {}},
        console: {log: say('info'), info: say('info'), debug: say('debug'), warn: say('warn'), error: say('error')},
        setTimeout: (fn, ms, ...args) => addTimer(fn, ms, false, args),
        setInterval: (fn, ms, ...args) => addTimer(fn, ms, true, args),
        clearTimeout: clearTimer,
        clearInterval: clearTimer,
        queueMicrotask: fn => { Promise.resolve().then(fn); },
        requestAnimationFrame: fn => addTimer(() => fn(Date.now()), 16, false, []),
        crypto: {
            randomUUID: () => GLib.uuid_string_random(),
            getRandomValues: array => {
                const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
                bytes.set(randomBytes(bytes.length));
                return array;
            },
            subtle: {
                digest: async (algorithm, data) => {
                    const name = typeof algorithm === 'string' ? algorithm : algorithm?.name;
                    if (name !== 'SHA-256') throw new Error(`unsupported digest ${name}`);
                    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data.buffer ?? data);
                    return hexBytes(GLib.compute_checksum_for_data(GLib.ChecksumType.SHA256, bytes)).buffer;
                },
            },
        },
        __native: {
            redraw,
            invoke(command, argsJson, resolve, reject) {
                let args;
                try {
                    args = JSON.parse(argsJson || '{}');
                } catch {
                    args = {};
                }
                Promise.resolve()
                    .then(() => invoke(command, args))
                    .then(value => resolve(value === undefined ? undefined : JSON.stringify(value)),
                        e => reject(e instanceof Error ? e.message : String(e)));
            },
        },
    };
    sandbox.window = sandbox;
    sandbox.self = sandbox;

    /** Stops every timer the palette's code left running. */
    const dispose = () => {
        for (const id of timers) GLib.source_remove(id);
        timers.clear();
    };
    return {sandbox, dispose};
}
