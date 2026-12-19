import { createHmac, randomInt } from 'node:crypto';

// Single-use recovery codes for two-step verification: ten codes of ten characters, shown
// as "abcde-23456". Only an HMAC of each (keyed by a server secret) is stored.

export const RECOVERY_CODE_RULES = {
  count: 10,
  /** 10 characters from 32: 50 bits each, and only 10 tries before a 15-minute pause. */
  length: 10,
} as const;

/** No 0/o, 1/l/i, so codes are easy to read back from paper. */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

function generateCode(): string {
  let raw = '';
  for (let index = 0; index < RECOVERY_CODE_RULES.length; index += 1) {
    raw += ALPHABET[randomInt(ALPHABET.length)];
  }
  const half = RECOVERY_CODE_RULES.length / 2;
  return `${raw.slice(0, half)}-${raw.slice(half)}`;
}

/** A new set of distinct codes, formatted for showing. */
export function generateRecoveryCodes(): string[] {
  const codes = new Set<string>();
  while (codes.size < RECOVERY_CODE_RULES.count) codes.add(generateCode());
  return [...codes];
}

/** What a person typed, as stored: lower case, without spaces or dashes; null if impossible. */
export function normaliseRecoveryCode(typed: string): string | null {
  const clean = typed.toLowerCase().replace(/[\s-]/g, '');
  if (clean.length !== RECOVERY_CODE_RULES.length) return null;
  return [...clean].every((char) => ALPHABET.includes(char)) ? clean : null;
}

/** The stored HMAC of a code (formatted or typed). */
export function recoveryCodeDigest(key: Buffer, userId: string, code: string): string | null {
  const clean = normaliseRecoveryCode(code);
  if (!clean) return null;
  return createHmac('sha256', key).update(`recovery:${userId}:${clean}`, 'utf8').digest('hex');
}
