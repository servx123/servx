import { createHash, randomBytes, randomInt } from 'crypto';

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

// Long random token for customer sessions. Only its hash is stored.
export function randomToken(): string {
  return randomBytes(32).toString('base64url');
}

// Six-digit one-time code.
export function randomOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function fromNow(minutes: number): Date {
  return new Date(Date.now() + minutes * 60_000);
}
