import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

// 32 random bytes, so the token can't be guessed.
export function generateQrToken(): string {
  return randomBytes(32).toString('base64url');
}

// Store this hash in the database. It is used to look up a scanned QR.
export function hashQrToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function encryptionKey(secret: string): Buffer {
  return createHash('sha256').update(`qr:${secret}`).digest();
}

// Encrypts the raw token so staff can show the same QR again. Uses AES-256-GCM.
export function encryptQrToken(token: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(secret), iv);
  const data = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64url')).join('.');
}

export function decryptQrToken(enc: string, secret: string): string {
  const [iv, tag, data] = enc.split('.').map((part) => Buffer.from(part, 'base64url'));
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(secret), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}
