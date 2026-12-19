import { randomBytes } from 'node:crypto';
import {
  generateRecoveryCodes,
  normaliseRecoveryCode,
  RECOVERY_CODE_RULES,
  recoveryCodeDigest,
} from './recovery-codes';

const KEY = randomBytes(32);
const USER = '019a7c1e-5b2d-7c40-9a1e-2f3b4c5d6e7f';

describe('recovery codes', () => {
  it('makes ten distinct, readable codes', () => {
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(RECOVERY_CODE_RULES.count);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) expect(code).toMatch(/^[a-z2-9]{5}-[a-z2-9]{5}$/);
    expect(codes.join('')).not.toMatch(/[01ilo]/);
  });

  it('reads codes typed with any case, spaces or no dash', () => {
    expect(normaliseRecoveryCode('ABCDE-23456')).toBe('abcde23456');
    expect(normaliseRecoveryCode(' abcde 23456 ')).toBe('abcde23456');
    expect(normaliseRecoveryCode('abcde2345')).toBeNull();
    expect(normaliseRecoveryCode('abcde-2345o')).toBeNull();
  });

  it('digests the same code the same way, per user', () => {
    const digest = recoveryCodeDigest(KEY, USER, 'abcde-23456');
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    expect(recoveryCodeDigest(KEY, USER, 'ABCDE23456')).toBe(digest);
    expect(recoveryCodeDigest(KEY, '019a7c1e-0000-7000-8000-000000000000', 'abcde-23456')).not.toBe(
      digest,
    );
    expect(recoveryCodeDigest(KEY, USER, 'nope')).toBeNull();
  });
});
