/** The providers candidates may log in with. */
export type SignInProvider = 'google' | 'apple';

/** What the backend trusts about a candidate after a provider confirmed who they are. */
export interface SignInIdentity {
  readonly provider: SignInProvider;
  /** The provider's own stable user ID (Google `sub`, Apple `sub`). */
  readonly subject: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly name: string | null;
}

/**
 * Why a provider sign-in was refused:
 * - INVALID_CODE: Google refused the authorization code (used, expired or not for this app).
 * - INVALID_TOKEN: the ID token is invalid, expired, revoked or not for this app.
 * - UNSUPPORTED_PROVIDER: the token comes from a provider this route does not accept.
 * - NO_EMAIL: the provider did not share the email address.
 */
export type SignInRefusal = 'INVALID_CODE' | 'INVALID_TOKEN' | 'UNSUPPORTED_PROVIDER' | 'NO_EMAIL';

export type SignInVerification =
  | { readonly ok: true; readonly identity: SignInIdentity }
  | { readonly ok: false; readonly reason: SignInRefusal }
  /** The provider could not be reached (network or provider outage): try again later. */
  | { readonly ok: false; readonly reason: 'UNREACHABLE' };
