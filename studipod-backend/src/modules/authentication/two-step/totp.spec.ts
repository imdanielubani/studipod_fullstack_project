import {
  base32Decode,
  base32Encode,
  generateTotpSecret,
  hotp,
  matchTotp,
  otpauthUri,
  totpAt,
  totpStep,
} from './totp';

// RFC 4226 appendix D and RFC 6238 appendix B use the ASCII secret "12345678901234567890".
const RFC_SECRET = Buffer.from('12345678901234567890', 'ascii');
const RFC_SECRET_BASE32 = base32Encode(RFC_SECRET);

describe('base32', () => {
  it('round-trips bytes and matches RFC 4648 vectors', () => {
    expect(base32Encode(Buffer.from('foobar'))).toBe('MZXW6YTBOI');
    expect(base32Decode('MZXW6YTBOI').toString()).toBe('foobar');
    expect(base32Decode('mzxw 6ytb oi====').toString()).toBe('foobar');
    const secret = generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Decode(secret)).toHaveLength(20);
  });

  it('refuses characters outside the alphabet', () => {
    expect(() => base32Decode('ABC1')).toThrow('Invalid base32');
  });
});

describe('hotp (RFC 4226 appendix D)', () => {
  it.each([
    [0, '755224'],
    [1, '287082'],
    [2, '359152'],
    [3, '969429'],
    [9, '520489'],
  ])('counter %i gives %s', (counter, code) => {
    expect(hotp(RFC_SECRET, counter)).toBe(code);
  });
});

describe('totp (RFC 6238 appendix B, SHA-1, 8 digits)', () => {
  it.each([
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
  ])('at %i seconds', (seconds, code) => {
    expect(hotp(RFC_SECRET, totpStep(new Date(seconds * 1000)), 8)).toBe(code);
  });
});

describe('matchTotp', () => {
  const now = new Date('2026-12-19T10:00:15.000Z');
  const step = totpStep(now);

  it('accepts the current code and one step either side', () => {
    expect(matchTotp(RFC_SECRET_BASE32, totpAt(RFC_SECRET_BASE32, now), now)).toBe(step);
    const before = new Date(now.getTime() - 30_000);
    const after = new Date(now.getTime() + 30_000);
    expect(matchTotp(RFC_SECRET_BASE32, totpAt(RFC_SECRET_BASE32, before), now)).toBe(step - 1);
    expect(matchTotp(RFC_SECRET_BASE32, totpAt(RFC_SECRET_BASE32, after), now)).toBe(step + 1);
  });

  it('refuses codes two steps away, wrong codes and malformed input', () => {
    const old = new Date(now.getTime() - 60_000);
    const late = new Date(now.getTime() + 60_000);
    const oldCode = totpAt(RFC_SECRET_BASE32, old);
    const lateCode = totpAt(RFC_SECRET_BASE32, late);
    const nearby = [-1, 0, 1].map((offset) =>
      totpAt(RFC_SECRET_BASE32, new Date(now.getTime() + offset * 30_000)),
    );
    if (!nearby.includes(oldCode)) expect(matchTotp(RFC_SECRET_BASE32, oldCode, now)).toBeNull();
    if (!nearby.includes(lateCode)) expect(matchTotp(RFC_SECRET_BASE32, lateCode, now)).toBeNull();
    const wrong = nearby.includes('000000') ? '999999' : '000000';
    expect(matchTotp(RFC_SECRET_BASE32, wrong, now)).toBeNull();
    expect(matchTotp(RFC_SECRET_BASE32, '12345', now)).toBeNull();
    expect(matchTotp(RFC_SECRET_BASE32, '12345a', now)).toBeNull();
  });
});

describe('otpauthUri', () => {
  it('names StudiPod and the account, with the standard parameters', () => {
    const uri = otpauthUri('JBSWY3DPEHPK3PXP', 'amara.okafor@example.com', 'StudiPod');
    expect(uri).toBe(
      'otpauth://totp/StudiPod:amara.okafor%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=StudiPod&algorithm=SHA1&digits=6&period=30',
    );
  });
});
