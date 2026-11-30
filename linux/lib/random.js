// SPDX-License-Identifier: MIT
// Random bytes from the kernel, for keys and nonces: GLib's own generator is not meant for them.

import Gio from 'gi://Gio';

export function randomBytes(n) {
    const stream = Gio.File.new_for_path('/dev/urandom').read(null);
    try {
        const bytes = stream.read_bytes(n, null).toArray();
        if (bytes.length !== n) throw new Error('short read from /dev/urandom');
        return bytes;
    } finally {
        stream.close(null);
    }
}
