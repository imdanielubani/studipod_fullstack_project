import { digestsMatch, generateNumericCode, generateOpaqueToken, hmacDigest } from './secure-token';

describe('secure tokens', () => {
  it('generates 256-bit URL-safe tokens that do not repeat', () => {
    const first = generateOpaqueToken();
    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generateOpaqueToken()).not.toBe(first);
  });

  it('generates numeric codes of the requested length, keeping leading zeros', () => {
    const codes = Array.from({ length: 200 }, () => generateNumericCode(6));
    expect(codes.every((code) => /^\d{6}$/.test(code))).toBe(true);
  });

  it('produces stable keyed digests that depend on the key', () => {
    expect(hmacDigest('key', 'value')).toBe(hmacDigest('key', 'value'));
    expect(hmacDigest('key', 'value')).not.toBe(hmacDigest('other-key', 'value'));
    expect(hmacDigest('key', 'value')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('compares digests in constant time and rejects mismatches', () => {
    const digest = hmacDigest('key', 'value');
    expect(digestsMatch(digest, hmacDigest('key', 'value'))).toBe(true);
    expect(digestsMatch(digest, hmacDigest('key', 'other'))).toBe(false);
    expect(digestsMatch(digest, 'abcd')).toBe(false);
    expect(digestsMatch('', '')).toBe(false);
  });
});
