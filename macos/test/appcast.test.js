// make-appcast.sh writes the feed Sparkle reads: one item, the .dmg's address, and an EdDSA
// signature that Sparkle's own sign_update accepts. Needs Sparkle's tools (swift package resolve).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {createPublicKey, generateKeyPairSync, verify} from 'node:crypto';

const macos = resolve(import.meta.dirname, '..');
const script = join(macos, 'scripts/make-appcast.sh');
const signUpdate = join(macos, '.build/artifacts/sparkle/Sparkle/bin/sign_update');
const skip = existsSync(signUpdate) ? false : 'Sparkle tools missing: run swift package resolve in macos/';

/** A throwaway key, in Sparkle's format: the 32-byte seed in base64, and the raw public key. */
function testKey() {
    const {privateKey, publicKey} = generateKeyPairSync('ed25519');
    const seed = privateKey.export({format: 'der', type: 'pkcs8'}).subarray(-32);
    const pub = publicKey.export({format: 'der', type: 'spki'}).subarray(-32);
    return {secret: seed.toString('base64'), pub: pub.toString('base64')};
}

function run(dmg, version, secret, cwd = undefined) {
    return execFileSync(script, [dmg, version], {input: secret, encoding: 'utf8', cwd});
}

test('the feed points at the release .dmg, signed', {skip}, () => {
    const dir = mkdtempSync(join(tmpdir(), 'appcast-'));
    const dmg = join(dir, 'Pastille_9.8.7_universal.dmg');
    writeFileSync(dmg, 'not really a disk image');
    const key = testKey();

    const xml = run(dmg, '9.8.7', key.secret);

    assert.match(xml, /<sparkle:version>9\.8\.7<\/sparkle:version>/);
    assert.match(xml, /<sparkle:shortVersionString>9\.8\.7<\/sparkle:shortVersionString>/);
    assert.match(xml, /<sparkle:minimumSystemVersion>12\.0<\/sparkle:minimumSystemVersion>/);
    assert.match(xml, /url="https:\/\/github\.com\/getpastille\/pastille\/releases\/download\/v9\.8\.7\/Pastille_9\.8\.7_universal\.dmg"/);
    assert.match(xml, new RegExp(`length="${readFileSync(dmg).length}"`));
    const signature = xml.match(/sparkle:edSignature="([^"]+)"/)?.[1];
    assert.ok(signature, 'no signature in the feed');
    // What Sparkle checks: an Ed25519 signature of the file's bytes, against the public key.
    const spki = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(key.pub, 'base64')]);
    const ok = verify(null, readFileSync(dmg), createPublicKey({key: spki, format: 'der', type: 'spki'}), Buffer.from(signature, 'base64'));
    assert.ok(ok, 'the signature does not match the .dmg');
});

test('a .dmg path relative to where it is run from is found, as in CI', {skip}, () => {
    const dir = mkdtempSync(join(tmpdir(), 'appcast-'));
    writeFileSync(join(dir, 'Pastille_1.2.3_universal.dmg'), 'x');
    const xml = run('Pastille_1.2.3_universal.dmg', '1.2.3', testKey().secret, dir);
    assert.match(xml, /Pastille_1\.2\.3_universal\.dmg"/);
});

test('a missing key stops the release instead of shipping an unsigned feed', {skip}, () => {
    const dir = mkdtempSync(join(tmpdir(), 'appcast-'));
    const dmg = join(dir, 'Pastille_1.0.0_universal.dmg');
    writeFileSync(dmg, 'x');
    assert.throws(() => run(dmg, '1.0.0', ''));
});

test('a version that is not x.y.z is refused', {skip}, () => {
    const dir = mkdtempSync(join(tmpdir(), 'appcast-'));
    const dmg = join(dir, 'Pastille.dmg');
    writeFileSync(dmg, 'x');
    assert.throws(() => run(dmg, '1.0"<x>', testKey().secret));
});
