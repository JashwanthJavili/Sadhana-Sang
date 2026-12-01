// Run: node --experimental-strip-types scripts/e2ee.test.mjs
import assert from 'node:assert/strict';
import {
  encryptEnvelope, decryptEnvelope, generateDeviceKeys, safetyCodeFor, createBackup, restoreBackup, PREFIX, isChatCiphertext, looksLikeOldCiphertext,
} from '../services/e2eeCore.ts';

let passed = 0;
const t = async (name, fn) => {
  try { await fn(); passed++; console.log('ok  ', name); }
  catch (e) { console.error('FAIL', name, '\n', e); process.exitCode = 1; }
};

const dev = async (id) => ({ id, ...(await generateDeviceKeys()) });
const rcpt = (d) => ({ id: d.id, pub: d.pub });

const alicePhone = await dev('alice:phone');
const aliceLaptop = await dev('alice:laptop');
const bob = await dev('bob:phone');
const eve = await dev('eve:phone');

await t('recipient and sender can both read', async () => {
  const c = await encryptEnvelope('Hare Krishna', [rcpt(alicePhone), rcpt(bob)]);
  assert.equal(await decryptEnvelope(c, bob.id, bob.privateKey), 'Hare Krishna');
  assert.equal(await decryptEnvelope(c, alicePhone.id, alicePhone.privateKey), 'Hare Krishna');
});
await t('a third party cannot read', async () => {
  const c = await encryptEnvelope('secret', [rcpt(alicePhone), rcpt(bob)]);
  assert.equal(await decryptEnvelope(c, eve.id, eve.privateKey), null);
});
await t('a third party using someone else’s id with their own key fails', async () => {
  const c = await encryptEnvelope('secret', [rcpt(alicePhone), rcpt(bob)]);
  assert.equal(await decryptEnvelope(c, bob.id, eve.privateKey), null);
});
await t('multiple devices of one user can all read', async () => {
  const c = await encryptEnvelope('both', [rcpt(alicePhone), rcpt(aliceLaptop), rcpt(bob)]);
  assert.equal(await decryptEnvelope(c, aliceLaptop.id, aliceLaptop.privateKey), 'both');
  assert.equal(await decryptEnvelope(c, alicePhone.id, alicePhone.privateKey), 'both');
});
await t('a device registered later cannot read earlier messages', async () => {
  const c = await encryptEnvelope('old', [rcpt(alicePhone), rcpt(bob)]);
  assert.equal(await decryptEnvelope(c, aliceLaptop.id, aliceLaptop.privateKey), null);
});
await t('ciphertext does not contain the plaintext', async () => {
  const c = await encryptEnvelope('findme-plaintext', [rcpt(bob)]);
  assert.ok(!c.includes('findme-plaintext'));
  assert.ok(!Buffer.from(c.slice(PREFIX.length), 'base64').toString().includes('findme-plaintext'));
});
await t('same message encrypts differently each time', async () => {
  const a = await encryptEnvelope('same', [rcpt(bob)]);
  const b = await encryptEnvelope('same', [rcpt(bob)]);
  assert.notEqual(a, b);
});
await t('tampered ciphertext is rejected', async () => {
  const c = await encryptEnvelope('hello', [rcpt(bob)]);
  const env = JSON.parse(Buffer.from(c.slice(PREFIX.length), 'base64').toString());
  const ct = Buffer.from(env.ct, 'base64'); ct[0] ^= 1; env.ct = ct.toString('base64');
  const bad = PREFIX + Buffer.from(JSON.stringify(env)).toString('base64');
  assert.equal(await decryptEnvelope(bad, bob.id, bob.privateKey), null);
});
await t('tampered wrapped key is rejected', async () => {
  const c = await encryptEnvelope('hello', [rcpt(bob)]);
  const env = JSON.parse(Buffer.from(c.slice(PREFIX.length), 'base64').toString());
  const wk = Buffer.from(env.keys[bob.id].wk, 'base64'); wk[0] ^= 1; env.keys[bob.id].wk = wk.toString('base64');
  const bad = PREFIX + Buffer.from(JSON.stringify(env)).toString('base64');
  assert.equal(await decryptEnvelope(bad, bob.id, bob.privateKey), null);
});
await t('garbage and non-encrypted input never throw', async () => {
  for (const g of ['', 'hello', PREFIX, PREFIX + 'not-base64!!', PREFIX + btoa('{}'), PREFIX + btoa('null')]) {
    assert.equal(await decryptEnvelope(g, bob.id, bob.privateKey), null);
  }
});
await t('unicode, emoji, Telugu, Hindi, long and empty-ish text round-trip', async () => {
  const samples = ['🙏 Hare Krishna 🌸', 'హరే కృష్ణ', 'हरे कृष्ण', 'a'.repeat(20000), ' ', 'line1\nline2\ttab', '"quotes" & <tags>'];
  for (const s of samples) {
    const c = await encryptEnvelope(s, [rcpt(alicePhone), rcpt(bob)]);
    assert.equal(await decryptEnvelope(c, bob.id, bob.privateKey), s);
  }
});
await t('encrypting with no recipients throws', async () => {
  await assert.rejects(() => encryptEnvelope('x', []));
});
await t('many recipients (20 devices) still works', async () => {
  const ds = await Promise.all(Array.from({ length: 20 }, (_, i) => dev(`u${i}:d`)));
  const c = await encryptEnvelope('crowd', ds.map(rcpt));
  assert.equal(await decryptEnvelope(c, ds[19].id, ds[19].privateKey), 'crowd');
});
await t('old ciphertext / plain text detection', () => {
  assert.ok(looksLikeOldCiphertext('A'.repeat(80)));
  assert.ok(!looksLikeOldCiphertext('Hare Krishna prabhu'));
  assert.ok(!looksLikeOldCiphertext('a'.repeat(80) + ' spaces make it text'));
  assert.ok(isChatCiphertext(PREFIX + 'x'));
  assert.ok(!isChatCiphertext('hi'));
});

await t('safety code is stable, order-independent and changes with a key', async () => {
  const a = await safetyCodeFor([rcpt(alicePhone), rcpt(bob)]);
  const b = await safetyCodeFor([rcpt(bob), rcpt(alicePhone)]);
  assert.equal(a, b);
  assert.match(a, /^\d{5}( \d{5}){5}$/);
  assert.notEqual(a, await safetyCodeFor([rcpt(alicePhone), rcpt(eve)]));
});
await t('backup restores the same key; wrong passphrase and junk fail', async () => {
  const file = await createBackup({ deviceId: 'phone', pub: bob.pub, privateKey: bob.privateKey }, 'correct horse');
  const c = await encryptEnvelope('after restore', [rcpt(bob)]);
  const r = await restoreBackup(file, 'correct horse');
  assert.equal(r.deviceId, 'phone');
  assert.equal(await decryptEnvelope(c, bob.id, r.privateKey), 'after restore');
  assert.equal(await restoreBackup(file, 'wrong pass'), null);
  assert.equal(await restoreBackup('junk', 'correct horse'), null);
  assert.equal(await restoreBackup('', 'x'), null);
  await assert.rejects(() => createBackup({ deviceId: 'p', pub: bob.pub, privateKey: bob.privateKey }, 'short'));
});

console.log(`\n${passed} passed`);
