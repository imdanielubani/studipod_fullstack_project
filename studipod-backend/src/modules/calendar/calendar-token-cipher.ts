import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { parseTwoStepKey } from '../authentication/two-step/two-step-cipher';

// Encryption at rest for calendar OAuth tokens: AES-256-GCM, like two-step secrets, under a
// key derived (HKDF-SHA256) from TWO_STEP_ENCRYPTION_KEY with its own label, so no new secret
// is needed and the two keys are never the same. The candidate's id and the provider are the
// additional data: a token copied onto another row doesn't decrypt.

const KEY_BYTES = 32;
const IV_BYTES = 12;
const VERSION = 'c1';
const KEY_LABEL = 'studipod calendar tokens';

export class CalendarTokenCipher {
  private readonly key: Buffer;

  constructor(twoStepKeyBase64: string) {
    const root = parseTwoStepKey(twoStepKeyBase64);
    if (!root) throw new Error('TWO_STEP_ENCRYPTION_KEY must be 32 random bytes, base64');
    this.key = Buffer.from(hkdfSync('sha256', root, Buffer.alloc(0), KEY_LABEL, KEY_BYTES));
  }

  /** "c1.<iv>.<tag>.<ciphertext>", each base64url. */
  encrypt(plaintext: string, owner: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    cipher.setAAD(Buffer.from(owner, 'utf8'));
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return [VERSION, iv, cipher.getAuthTag(), ciphertext]
      .map((part) => (typeof part === 'string' ? part : part.toString('base64url')))
      .join('.');
  }

  /** Throws when the value was changed, belongs to another row or used another key. */
  decrypt(stored: string, owner: string): string {
    const [version, iv, tag, ciphertext] = stored.split('.');
    if (version !== VERSION || !iv || !tag || ciphertext === undefined) {
      throw new Error('Unreadable calendar token');
    }
    const decipher = createDecipheriv('aes-256-gcm', this.key, Buffer.from(iv, 'base64url'));
    decipher.setAAD(Buffer.from(owner, 'utf8'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }
}

/** The additional data of a connection's tokens. */
export const tokenOwner = (userId: string, provider: string): string =>
  `calendar:${userId}:${provider}`;
