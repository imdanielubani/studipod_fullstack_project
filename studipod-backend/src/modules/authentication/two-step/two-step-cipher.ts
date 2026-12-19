import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

// Encryption at rest for two-step secrets: AES-256-GCM under TWO_STEP_ENCRYPTION_KEY, with the
// user's id as additional data so a secret copied onto another account doesn't decrypt.

const KEY_BYTES = 32;
const IV_BYTES = 12;
const VERSION = 'v1';

/** The key from its base64 form; null unless it is exactly 32 bytes. */
export function parseTwoStepKey(base64: string): Buffer | null {
  const text = base64.trim();
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(text)) return null;
  const key = Buffer.from(text, 'base64');
  return key.length === KEY_BYTES ? key : null;
}

/** Problems with the configured key, for the start-up check. */
export function twoStepKeyProblems(base64: string, strict: boolean): string[] {
  if (!base64) return ['TWO_STEP_ENCRYPTION_KEY is not set'];
  if (strict && base64.includes('change-me')) {
    return ['TWO_STEP_ENCRYPTION_KEY still contains a placeholder'];
  }
  return parseTwoStepKey(base64)
    ? []
    : ['TWO_STEP_ENCRYPTION_KEY must be 32 random bytes, base64 (openssl rand -base64 32)'];
}

export class TwoStepCipher {
  private readonly key: Buffer;
  /** A separate key, derived from the same secret, for recovery-code digests. */
  readonly digestKey: Buffer;

  constructor(base64Key: string) {
    const key = parseTwoStepKey(base64Key);
    if (!key) throw new Error('TWO_STEP_ENCRYPTION_KEY must be 32 random bytes, base64');
    this.key = key;
    this.digestKey = Buffer.from(
      hkdfSync('sha256', key, Buffer.alloc(0), 'studipod two-step recovery codes', KEY_BYTES),
    );
  }

  /** "v1.<iv>.<tag>.<ciphertext>", each base64url. */
  encrypt(plaintext: string, userId: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    cipher.setAAD(Buffer.from(userId, 'utf8'));
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return [VERSION, iv, cipher.getAuthTag(), ciphertext]
      .map((part) => (typeof part === 'string' ? part : part.toString('base64url')))
      .join('.');
  }

  /** Throws when the value was changed, belongs to another user or used another key. */
  decrypt(stored: string, userId: string): string {
    const [version, iv, tag, ciphertext] = stored.split('.');
    if (version !== VERSION || !iv || !tag || ciphertext === undefined) {
      throw new Error('Unreadable two-step secret');
    }
    const decipher = createDecipheriv('aes-256-gcm', this.key, Buffer.from(iv, 'base64url'));
    decipher.setAAD(Buffer.from(userId, 'utf8'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }
}
