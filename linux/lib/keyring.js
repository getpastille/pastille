// SPDX-License-Identifier: MIT
// The history key in the GNOME keyring, under the same name the former Linux app (Rust crate
// `keyring`) gave it, so the history it sealed stays readable: service io.github.perloudo.pastille,
// account history-key, the key in hex. Created on first use; asked without blocking the shell.

import Gio from 'gi://Gio';
import Secret from 'gi://Secret';

import {bytesToHex, hexToBytes} from './seal.js';
import {randomBytes} from './random.js';

Gio._promisify(Secret, 'password_lookup', 'password_lookup_finish');
Gio._promisify(Secret, 'password_store', 'password_store_finish');

export const SERVICE = 'io.github.perloudo.pastille';
export const ACCOUNT = 'history-key';

const SCHEMA = new Secret.Schema('org.freedesktop.Secret.Generic', Secret.SchemaFlags.DONT_MATCH_NAME, {
    service: Secret.SchemaAttributeType.STRING,
    username: Secret.SchemaAttributeType.STRING,
    target: Secret.SchemaAttributeType.STRING,
    application: Secret.SchemaAttributeType.STRING,
});

/**
 * The 32-byte history key, created and stored when there is none. Null when the keyring cannot
 * be reached: the history then stays in memory only, as the log says.
 */
export async function historyKey({service = SERVICE, account = ACCOUNT, log = () => {}} = {}) {
    try {
        const stored = await Secret.password_lookup(SCHEMA, {service, username: account}, null);
        if (stored) {
            const key = hexToBytes(stored);
            if (key) return key;
            log('error', 'keyring: the stored history key is not 32 bytes in hex; the history stays in memory only');
            return null;
        }
        const key = randomBytes(32);
        await Secret.password_store(SCHEMA, {service, username: account, target: 'default', application: 'pastille'},
            Secret.COLLECTION_DEFAULT, 'Pastille history key', bytesToHex(key), null);
        return key;
    } catch (e) {
        log('error', `keyring: ${e.message}; the history stays in memory only`);
        return null;
    }
}
