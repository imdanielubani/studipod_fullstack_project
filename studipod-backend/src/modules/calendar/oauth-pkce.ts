import { createHash, randomBytes } from 'node:crypto';

// OAuth 2.0 helpers for the calendar connect flow: PKCE (RFC 7636, S256), the state value and
// the browser binding. Pure functions, no I/O.

const RANDOM_BYTES = 32;

/** 43 URL-safe characters (256 bits): the PKCE code verifier, the state and the binding. */
export function randomToken(): string {
  return randomBytes(RANDOM_BYTES).toString('base64url');
}

/** The S256 code challenge for a verifier. */
export function codeChallenge(verifier: string): string {
  return createHash('sha256').update(verifier, 'ascii').digest('base64url');
}

/** SHA-256 hex, for keeping the state and the browser binding without the values. */
export function digest(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

/**
 * The email in an ID token the provider just returned from its token endpoint over TLS. Per
 * OpenID Connect Core 3.1.3.7 a token received this way needs no signature check; it is only
 * used as a label in Settings. Null when there is none.
 */
export function emailFromIdToken(idToken: string | undefined): string | null {
  const payload = idToken?.split('.')[1];
  if (!payload) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<
      string,
      unknown
    >;
    const email = [claims.email, claims.preferred_username].find(
      (value): value is string => typeof value === 'string' && value.includes('@'),
    );
    return email ? email.toLowerCase().slice(0, 320) : null;
  } catch {
    return null;
  }
}
