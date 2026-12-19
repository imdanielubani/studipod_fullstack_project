import { createHmac, randomBytes } from 'node:crypto';

// Time-based one-time passwords (RFC 6238, built on HOTP from RFC 4226) as authenticator
// apps use them: SHA-1, 6 digits, 30-second steps. Implemented on node:crypto so there is no
// extra dependency; checked against the RFC test vectors in totp.spec.ts.

export const TOTP_RULES = {
  digits: 6,
  periodSeconds: 30,
  /** Codes from one step before or after are accepted too (clock drift and typing time). */
  window: 1,
  /** 160 bits, the size RFC 4226 recommends for SHA-1. */
  secretBytes: 20,
} as const;

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const MS_PER_SECOND = 1000;

/** RFC 4648 base32 without padding, as otpauth:// URIs and authenticator apps expect. */
export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

/** Reads base32 (any case, spaces and padding ignored). Throws on other characters. */
export function base32Decode(text: string): Buffer {
  const clean = text.replace(/[\s=]/g, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index < 0) throw new Error('Invalid base32 character');
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** A new random secret, base32. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(TOTP_RULES.secretBytes));
}

/** HOTP (RFC 4226) for one counter value. */
export function hotp(
  secret: Buffer,
  counter: number,
  digits: number = TOTP_RULES.digits,
  algorithm: 'sha1' | 'sha256' | 'sha512' = 'sha1',
): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac(algorithm, secret).update(message).digest();
  const offset = (digest[digest.length - 1] ?? 0) & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return (binary % 10 ** digits).toString().padStart(digits, '0');
}

/** The 30-second step a moment falls in. */
export function totpStep(at: Date): number {
  return Math.floor(at.getTime() / MS_PER_SECOND / TOTP_RULES.periodSeconds);
}

/** The code an authenticator app shows at a moment. */
export function totpAt(secretBase32: string, at: Date): string {
  return hotp(base32Decode(secretBase32), totpStep(at));
}

/**
 * The step a code belongs to, within ±1 step of now, or null when it matches none. Callers
 * refuse a step at or before the last one accepted, so a code can't be used twice.
 */
export function matchTotp(secretBase32: string, code: string, at: Date): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const secret = base32Decode(secretBase32);
  const current = totpStep(at);
  let matched: number | null = null;
  // Every candidate is checked, so the time taken doesn't reveal which one matched.
  for (let offset = -TOTP_RULES.window; offset <= TOTP_RULES.window; offset += 1) {
    const step = current + offset;
    if (step >= 0 && constantTimeEqual(hotp(secret, step), code) && matched === null) {
      matched = step;
    }
  }
  return matched;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return difference === 0;
}

/**
 * The otpauth:// link an authenticator app reads from the QR code. The label is
 * "StudiPod:<email>", with the issuer repeated as a parameter as the apps recommend.
 */
export function otpauthUri(secretBase32: string, accountEmail: string, issuer: string): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(accountEmail)}`;
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_RULES.digits),
    period: String(TOTP_RULES.periodSeconds),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}
