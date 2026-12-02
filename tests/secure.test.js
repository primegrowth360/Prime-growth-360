// Encryption vault: AES-256-GCM with a PBKDF2 key from the passcode.
const test = require('node:test');
const assert = require('node:assert/strict');
const SEC = require('../js/secure.js');

const FAST = 2000; // fewer rounds keep the test quick; the app uses 310,000

test('seal and open round-trip with the right passcode', async () => {
  const session = await SEC.createSession('green-mango-42', FAST);
  const data = { customers: [{ name: 'Rahul ₹ "quotes" <b>' }], n: 7 };
  const vault = await SEC.seal(session, data);
  assert.equal(SEC.isVault(vault), true);
  assert.equal(vault.iter, FAST);
  assert.ok(!JSON.stringify(vault).includes('Rahul'), 'ciphertext must not contain plain text');
  const opened = await SEC.open(vault, 'green-mango-42');
  assert.deepEqual(opened.data, data);
  // the reopened session can seal again
  const again = await SEC.open(await SEC.seal(opened.session, { ok: 1 }), 'green-mango-42');
  assert.deepEqual(again.data, { ok: 1 });
});

test('wrong passcode is rejected with BAD_PASSCODE', async () => {
  const session = await SEC.createSession('right-pass', FAST);
  const vault = await SEC.seal(session, { secret: 1 });
  await assert.rejects(SEC.open(vault, 'wrong-pass'), (e) => e.code === 'BAD_PASSCODE');
});

test('tampered ciphertext is rejected', async () => {
  const session = await SEC.createSession('right-pass', FAST);
  const vault = await SEC.seal(session, { secret: 1 });
  const bytes = Buffer.from(vault.ct, 'base64');
  bytes[0] ^= 1;
  await assert.rejects(SEC.open(Object.assign({}, vault, { ct: bytes.toString('base64') }), 'right-pass'));
});

test('each seal uses a fresh IV', async () => {
  const session = await SEC.createSession('right-pass', FAST);
  const a = await SEC.seal(session, { x: 1 });
  const b = await SEC.seal(session, { x: 1 });
  assert.notEqual(a.iv, b.iv);
  assert.notEqual(a.ct, b.ct);
});

test('passcode rules and tokens', () => {
  assert.match(SEC.checkPasscode('12345'), /6 characters/);
  assert.match(SEC.checkPasscode('111111'), /easy/);
  assert.match(SEC.checkPasscode('123456'), /easy/);
  assert.equal(SEC.checkPasscode('Shree@2026'), '');
  assert.match(SEC.token(), /^[a-f0-9]{36}$/);
  assert.notEqual(SEC.token(), SEC.token());
  assert.equal(SEC.isVault({ foo: 1 }), false);
});
