/**
 * Candidate authentication: what the webapp needs from studipod-backend.
 *
 * STATUS: served by the backend under `/auth/*` (studipod-backend `src/gateway/candidate-auth`,
 * Swagger tag "Candidate authentication"); see http-auth-api.ts. Google sign-in opens Google's
 * own pop-up (google-sign-in.ts) and sends the code to `POST /auth/oauth/google`; Apple sign-in
 * goes through Firebase Authentication (firebase-sign-in.ts) and `POST /auth/oauth/firebase`.
 * Operations, payloads and error codes are documented in
 * docs/api-integration/candidate-authentication-requirements.md.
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
  /** Blocked by StudiPod for serious or repeated harm. */
  accountBlocked: 'ACCOUNT_BLOCKED',
  /** Suspended automatically after upheld reports, until StudiPod reactivates it. */
  accountSuspended: 'ACCOUNT_SUSPENDED',
  ssoCancelled: 'SSO_CANCELLED',
  ssoEmailHasPassword: 'SSO_EMAIL_HAS_PASSWORD',
  /** The API refused the Google / Apple sign-in; `meta.reason` says why (SSO_FAILURE_REASONS). */
  ssoFailed: 'SSO_FAILED',
  /** No candidate authentication backend is configured for this build. */
  unavailable: 'AUTH_UNAVAILABLE',
  /** Two-step: a wrong, old or used code; `meta.attemptsRemaining` before the pause. */
  twoStepCodeIncorrect: 'TWO_STEP_CODE_INCORRECT',
  /** Two-step: the log-in waited more than 5 minutes, was used, or had 5 wrong codes. */
  twoStepChallengeInvalid: 'TWO_STEP_CHALLENGE_INVALID',
} as const;

/** `meta.reason` of SSO_FAILED. */
export const SSO_FAILURE_REASONS = {
  /** The provider didn't share the email address. */
  noEmail: 'NO_EMAIL',
  /** The provider hasn't confirmed the email address belongs to the candidate. */
  emailNotVerified: 'EMAIL_NOT_VERIFIED',
} as const;

export type Candidate = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  emailVerified: boolean;
  /** Profile set-up is done; until then logging in leads to onboarding. */
  onboardingCompleted: boolean;
  /** The Home welcome and tour were seen on any device; Home shows them once per account. */
  homeIntroSeen: boolean;
  /** Free or Plus. Creating a study group needs Plus. Missing from older sessions: Free. */
  plan?: CandidatePlan;
};

export const CANDIDATE_PLANS = ['free', 'plus'] as const;
export type CandidatePlan = (typeof CANDIDATE_PLANS)[number];

export type Session = {
  /** Kept in memory only; the refresh token is an HttpOnly cookie set by the API. */
  accessToken: string;
  accessTokenExpiresAt: string;
  candidate: Candidate;
  /** Logging in reopened an account StudiPod had closed on request (within 30 days). */
  accountRestored?: boolean;
};

/** Logging in reached the code step: two-step verification is on for the account. */
export type TwoStepChallenge = {
  /** Single use, 5 minutes. Kept in memory only, never stored. */
  challengeToken: string;
  expiresAt: string;
};

/**
 * Thrown by `logIn` and `logInWithProvider` when the password (or Google / Apple) was right
 * but two-step verification is on: no session yet. `verifyTwoStep` with a code finishes.
 */
export class TwoStepRequired extends Error {
  readonly challenge: TwoStepChallenge;

  constructor(challenge: TwoStepChallenge) {
    super('Two-step verification is needed to finish logging in.');
    this.name = 'TwoStepRequired';
    this.challenge = challenge;
  }
}

export function isTwoStepRequired(error: unknown): error is TwoStepRequired {
  return error instanceof TwoStepRequired;
}

/** A code from the authenticator app, or one recovery code instead. */
export type SecondFactor = { code: string } | { recoveryCode: string };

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
  /**
   * `remember` false: the session ends when the browser closes. Rejects with TwoStepRequired
   * when two-step verification is on.
   */
  logIn(input: { email: string; password: string; remember: boolean }): Promise<Session>;
  /**
   * Opens the provider in a pop-up and resolves once the candidate is back. Rejects with
   * TwoStepRequired when two-step verification is on.
   */
  logInWithProvider(input: { provider: SsoProvider; signal: AbortSignal }): Promise<Session>;
  /** The code step of logging in: starts the session as log in does. */
  verifyTwoStep(input: { challengeToken: string } & SecondFactor): Promise<Session>;
  /**
   * Gets the provider pop-ups ready while the screen is shown (loads Google's script), so a
   * press opens the pop-up at once. Optional: builds without real providers skip it.
   */
  prepareProviders?(): void;
  /** Exchanges the refresh cookie for a session; rejects (401) when signed out. */
  refresh(input?: { signal?: AbortSignal }): Promise<Session>;
  /**
   * Renews the signed-in session before its access token expires and keeps it. Calls at the
   * same moment share one refresh; a refusal ends the session as expired.
   */
  renew(): Promise<Session>;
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
}
