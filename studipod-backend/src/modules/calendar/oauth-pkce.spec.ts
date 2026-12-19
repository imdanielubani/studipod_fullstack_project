import { createHash } from 'node:crypto';
import { codeChallenge, digest, emailFromIdToken, randomToken } from './oauth-pkce';

const idToken = (claims: Record<string, unknown>) =>
  `header.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.signature`;

describe('PKCE and state', () => {
  it('makes the S256 challenge: base64url of the SHA-256, no padding (RFC 7636 4.2)', () => {
    const verifier = randomToken();
    const standard = createHash('sha256').update(verifier).digest('base64');
    const expected = standard.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(codeChallenge(verifier)).toBe(expected);
    expect(codeChallenge(verifier)).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('makes 256-bit URL-safe values, never the same twice', () => {
    const values = new Set(Array.from({ length: 50 }, () => randomToken()));
    expect(values.size).toBe(50);
    for (const value of values) expect(value).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('keeps only a digest of the state', () => {
    expect(digest('state')).toMatch(/^[0-9a-f]{64}$/);
    expect(digest('state')).not.toBe(digest('other'));
  });
});

describe('emailFromIdToken', () => {
  it('reads the email, or Microsoft’s preferred_username', () => {
    expect(emailFromIdToken(idToken({ email: 'Amara@Gmail.com' }))).toBe('amara@gmail.com');
    expect(emailFromIdToken(idToken({ preferred_username: 'amara@outlook.com' }))).toBe(
      'amara@outlook.com',
    );
  });

  it('gives null without a usable email', () => {
    expect(emailFromIdToken(undefined)).toBeNull();
    expect(emailFromIdToken('not-a-jwt')).toBeNull();
    expect(emailFromIdToken('a.%%%.c')).toBeNull();
    expect(emailFromIdToken(idToken({ preferred_username: '+44 7700 900123' }))).toBeNull();
  });
});
