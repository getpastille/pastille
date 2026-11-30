// SPDX-License-Identifier: MIT
// The sealed format of everything Pastille writes about copies, the same as the Mac app's
// (macos/Sources/PastilleKit/Sealer.swift) and the former Linux app's, so one reads what the
// other wrote: "PASTILLE1\n", a 12-byte nonce, then the ciphertext and its 16-byte tag.
// ChaCha20-Poly1305 with the history key; without a key nothing can be sealed, and nothing is ever
// written in clear in its place.

import {chacha20poly1305} from '../vendor/noble.js';
import {randomBytes} from './random.js';

export const MAGIC = new TextEncoder().encode('PASTILLE1\n');
const NONCE_LEN = 12;

export const isSealed = bytes => bytes.length >= MAGIC.length && MAGIC.every((b, i) => bytes[i] === b);

export class Sealer {
    /** @param {Uint8Array|null} key  32 bytes, or null when the keyring gave none */
    constructor(key) {
        if (key && key.length !== 32) throw new Error('the history key must be 32 bytes');
        this.key = key ?? null;
    }

    get hasKey() {
        return this.key !== null;
    }

    seal(plain) {
        if (!this.key) throw new Error('no history key: nothing is sealed');
        const nonce = randomBytes(NONCE_LEN);
        const ciphertext = chacha20poly1305(this.key, nonce).encrypt(plain);
        const out = new Uint8Array(MAGIC.length + NONCE_LEN + ciphertext.length);
        out.set(MAGIC, 0);
        out.set(nonce, MAGIC.length);
        out.set(ciphertext, MAGIC.length + NONCE_LEN);
        return out;
    }

    /** The plain bytes; bytes never sealed (an older version) come back as they are. */
    open(bytes) {
        if (!isSealed(bytes)) return bytes;
        if (!this.key) throw new Error('sealed data but no key');
        const body = bytes.subarray(MAGIC.length);
        if (body.length < NONCE_LEN) throw new Error('truncated data');
        try {
            return chacha20poly1305(this.key, body.subarray(0, NONCE_LEN)).decrypt(body.subarray(NONCE_LEN));
        } catch {
            throw new Error('wrong key or damaged data');
        }
    }
}

export const hexToBytes = hex => /^[0-9a-f]{64}$/i.test(hex ?? '') ? Uint8Array.from(hex.match(/../g), h => parseInt(h, 16)) : null;
export const bytesToHex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
