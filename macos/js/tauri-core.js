// SPDX-License-Identifier: MIT
// Stands in for @tauri-apps/api/core in the native macOS app: a command goes to Swift, which
// answers it as the Rust side of the Tauri app does, now or later (reading an image takes time).

export function invoke(cmd, args = {}) {
    return new Promise((resolve, reject) => {
        globalThis.__native.invoke(cmd, JSON.stringify(args),
            json => resolve(json === undefined || json === '' ? null : JSON.parse(json)),
            message => reject(new Error(message)));
    });
}

/** Images are drawn by Swift from their path; the web's custom protocol is not needed. */
export const convertFileSrc = path => path;
