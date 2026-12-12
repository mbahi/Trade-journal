import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.DERIV_TOKEN_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');
const { encryptToken, decryptToken } = await import('../tokenCipher.js');

test('round-trips a token through encrypt/decrypt', () => {
  const plain = 'a1-realtokenlookslikethis0123456789';
  const encoded = encryptToken(plain);
  assert.notEqual(encoded, plain);
  assert.equal(decryptToken(encoded), plain);
});

test('rejects a tampered ciphertext instead of silently returning garbage', () => {
  const encoded = encryptToken('a1-anothertoken');
  const buf = Buffer.from(encoded, 'base64');
  buf[buf.length - 1] ^= 0xff; // flip a bit in the ciphertext
  const tampered = buf.toString('base64');
  assert.throws(() => decryptToken(tampered));
});
