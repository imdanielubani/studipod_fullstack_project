import { TwoStepCipher } from '../authentication/two-step/two-step-cipher';
import { CalendarTokenCipher, tokenOwner } from './calendar-token-cipher';

const KEY = Buffer.alloc(32, 7).toString('base64');

describe('CalendarTokenCipher', () => {
  const cipher = new CalendarTokenCipher(KEY);
  const owner = tokenOwner('user-1', 'google');

  it('encrypts each time differently and decrypts for the same candidate and provider', () => {
    const first = cipher.encrypt('ya29.refresh', owner);
    const second = cipher.encrypt('ya29.refresh', owner);
    expect(first).not.toBe(second);
    expect(first.startsWith('c1.')).toBe(true);
    expect(first).not.toContain('ya29');
    expect(cipher.decrypt(first, owner)).toBe('ya29.refresh');
  });

  it('refuses a token copied to another candidate or provider, or changed', () => {
    const stored = cipher.encrypt('secret-token', owner);
    expect(() => cipher.decrypt(stored, tokenOwner('user-2', 'google'))).toThrow();
    expect(() => cipher.decrypt(stored, tokenOwner('user-1', 'microsoft'))).toThrow();
    const [version, iv, tag, body] = stored.split('.');
    const flipped = `${version}.${iv}.${tag}.${(body ?? '').replace(/^./, (c) => (c === 'A' ? 'B' : 'A'))}`;
    expect(() => cipher.decrypt(flipped, owner)).toThrow();
    expect(() => cipher.decrypt('nonsense', owner)).toThrow('Unreadable calendar token');
  });

  it('uses its own key, derived from the two-step key, never the two-step key itself', () => {
    const twoStep = new TwoStepCipher(KEY);
    const stored = cipher.encrypt('token', owner);
    const asTwoStep = stored.replace(/^c1\./, 'v1.');
    expect(() => twoStep.decrypt(asTwoStep, owner)).toThrow();
  });

  it('needs a 32-byte base64 key', () => {
    expect(() => new CalendarTokenCipher('short')).toThrow('TWO_STEP_ENCRYPTION_KEY');
  });
});
