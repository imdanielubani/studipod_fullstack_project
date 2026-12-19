import { randomBytes } from 'node:crypto';
import { parseTwoStepKey, TwoStepCipher, twoStepKeyProblems } from './two-step-cipher';

const KEY = randomBytes(32).toString('base64');
const USER = '019a7c1e-5b2d-7c40-9a1e-2f3b4c5d6e7f';

describe('TwoStepCipher', () => {
  it('round-trips a secret and never stores it in the clear', () => {
    const cipher = new TwoStepCipher(KEY);
    const stored = cipher.encrypt('JBSWY3DPEHPK3PXP', USER);
    expect(stored).toMatch(/^v1\./);
    expect(stored).not.toContain('JBSWY3DPEHPK3PXP');
    expect(cipher.decrypt(stored, USER)).toBe('JBSWY3DPEHPK3PXP');
    // A fresh IV each time.
    expect(cipher.encrypt('JBSWY3DPEHPK3PXP', USER)).not.toBe(stored);
  });

  it('refuses another user, another key and tampering', () => {
    const cipher = new TwoStepCipher(KEY);
    const stored = cipher.encrypt('JBSWY3DPEHPK3PXP', USER);
    expect(() => cipher.decrypt(stored, '019a7c1e-0000-7000-8000-000000000000')).toThrow();
    expect(() =>
      new TwoStepCipher(randomBytes(32).toString('base64')).decrypt(stored, USER),
    ).toThrow();
    const parts = stored.split('.');
    const flipped = Buffer.from(parts[3] ?? '', 'base64url');
    flipped[0] = (flipped[0] ?? 0) ^ 1;
    parts[3] = flipped.toString('base64url');
    expect(() => cipher.decrypt(parts.join('.'), USER)).toThrow();
    expect(() => cipher.decrypt('nonsense', USER)).toThrow('Unreadable');
  });
});

describe('the key', () => {
  it('must be exactly 32 bytes of base64', () => {
    expect(parseTwoStepKey(KEY)).toHaveLength(32);
    expect(parseTwoStepKey(randomBytes(16).toString('base64'))).toBeNull();
    expect(parseTwoStepKey('not base64!')).toBeNull();
    expect(() => new TwoStepCipher('short')).toThrow('32 random bytes');
  });

  it('is reported at start-up when missing, a placeholder or the wrong size', () => {
    expect(twoStepKeyProblems('', false)).toEqual(['TWO_STEP_ENCRYPTION_KEY is not set']);
    expect(twoStepKeyProblems('change-me-run-generate-secrets', true)).toEqual([
      'TWO_STEP_ENCRYPTION_KEY still contains a placeholder',
    ]);
    expect(twoStepKeyProblems('abc', false)[0]).toContain('32 random bytes');
    expect(twoStepKeyProblems(KEY, true)).toEqual([]);
  });
});
