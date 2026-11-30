// SPDX-License-Identifier: MIT
// The one dependency the extension ships: ChaCha20-Poly1305 from @noble/ciphers (audited, pure
// JavaScript), bundled by linux/build.sh into vendor/noble.js. GJS has no WebCrypto.
export {chacha20poly1305} from '@noble/ciphers/chacha.js';
