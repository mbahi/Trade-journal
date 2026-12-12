// Encrypts/decrypts a Deriv OAuth token before it touches the database.
// AES-256-GCM with a server-only key (DERIV_TOKEN_ENCRYPTION_KEY — never
// NEXT_PUBLIC_, never sent to the browser), so a raw database read (a
// leaked service-role key, a misconfigured policy) exposes ciphertext,
// not a token someone could actually use against the user's Deriv account.
import crypto from 'node:crypto';

function getKey() {
  const raw = process.env.DERIV_TOKEN_ENCRYPTION_KEY;
  if (!raw) throw new Error('DERIV_TOKEN_ENCRYPTION_KEY is not set');
  const key = Buffer.from(raw, 'base64');
  if (key.length !== 32) throw new Error('DERIV_TOKEN_ENCRYPTION_KEY must decode (base64) to exactly 32 bytes');
  return key;
}

// Layout: iv (12 bytes) || authTag (16 bytes) || ciphertext, all base64'd
// together so the column only ever holds one opaque string.
export function encryptToken(plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, ciphertext]).toString('base64');
}

export function decryptToken(encoded) {
  const buf = Buffer.from(encoded, 'base64');
  const iv = buf.subarray(0, 12);
  const authTag = buf.subarray(12, 28);
  const ciphertext = buf.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}
