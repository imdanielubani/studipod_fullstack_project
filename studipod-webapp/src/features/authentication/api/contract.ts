/**
 * Candidate authentication: what the webapp needs from studipod-backend.
 *
 * STATUS: requirements only. The backend's candidate authentication is still a plan
 * (studipod-backend/docs/security/authentication-architecture.md), so no HTTP routes are
 * assumed here. The operations, payloads and error codes are documented in
 * docs/api-integration/candidate-authentication-requirements.md; the HTTP implementation
 * is added once the backend publishes the routes. Until then development uses the mock.
 */

export type SsoProvider = 'google' | 'apple';

/** Stable error codes the screens branch on (`ApiError.code`). */
export const AUTH_ERROR_CODES = {
  invalidCredentials: 'INVALID_CREDENTIALS',
  accountLocked: 'ACCOUNT_LOCKED',
  emailAlreadyRegistered: 'EMAIL_ALREADY_REGISTERED',
  codeIncorrect: 'CODE_INCORRECT',
  codeAttemptsExceeded: 'CODE_ATTEMPTS_EXCEEDED',
  resendTooSoon: 'RESEND_TOO_SOON',
  resetLinkInvalid: 'RESET_LINK_INVALID',
  passwordIncorrect: 'PASSWORD_INCORRECT',
  ssoCancelled: 'SSO_CANCELLED',
  ssoEmailHasPassword: 'SSO_EMAIL_HAS_PASSWORD',
  /** No candidate authentication backend is configured for this build. */
  unavailable: 'AUTH_UNAVAILABLE',
} as const;

export type Candidate = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  emailVerified: boolean;
  /** Profile set-up is done; until then logging in leads to onboarding. */
  onboardingCompleted: boolean;
};

export type Session = {
  /** Kept in memory only; the refresh token is an HttpOnly cookie set by the API. */
  accessToken: string;
  accessTokenExpiresAt: string;
  candidate: Candidate;
};

export type VerificationChallenge = {
  /** When the next "resend" is allowed (60 seconds after each send). */
  resendAvailableAt: string;
};

/** `meta` of INVALID_CREDENTIALS. */
export type AttemptsMeta = { attemptsRemaining: number };
/** `meta` of ACCOUNT_LOCKED. */
export type LockedMeta = { lockedUntil: string };
/** `meta` of SSO_EMAIL_HAS_PASSWORD. */
export type SsoEmailMeta = { email: string };
/** `meta` of RESEND_TOO_SOON. */
export type ResendMeta = { resendAvailableAt: string };

export interface AuthApi {
  signUp(input: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    acceptedTerms: true;
  }): Promise<Session>;
  /** `remember` false: the session ends when the browser closes. */
  logIn(input: { email: string; password: string; remember: boolean }): Promise<Session>;
  /** Opens the provider in a pop-up and resolves once the candidate is back. */
  logInWithProvider(input: { provider: SsoProvider; signal: AbortSignal }): Promise<Session>;
  /** Exchanges the refresh cookie for a session; rejects when signed out. */
  refresh(): Promise<Session>;
  verifyEmail(input: { code: string }): Promise<Candidate>;
  resendVerification(): Promise<VerificationChallenge>;
  /** Resolves whether or not the email has an account. */
  requestPasswordReset(input: { email: string }): Promise<void>;
  /** Returns the account email for a valid, unused reset link. */
  validateResetToken(input: { token: string }): Promise<{ email: string }>;
  resetPassword(input: {
    token: string;
    password: string;
    logOutOtherDevices: boolean;
  }): Promise<void>;
  logOut(input: { allDevices: boolean }): Promise<void>;
  deleteAccount(input: { password: string }): Promise<void>;
}
