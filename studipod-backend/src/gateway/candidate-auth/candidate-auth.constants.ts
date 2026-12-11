/** Why a candidate session ended (stored on `user_sessions.revoked_reason`). */
export const CANDIDATE_SESSION_REVOKED_REASONS = {
  idle: 'idle',
  tokenReuse: 'token-reuse',
  accountSuspended: 'account-suspended',
  loggedOut: 'logged-out',
  loggedOutEverywhere: 'logged-out-everywhere',
  passwordReset: 'password-reset',
} as const;

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/** Product rules from the design (10 · Authentication & Account). */
export const CANDIDATE_AUTH_RULES = {
  /**
   * Two tabs (or the app and a tab) refreshing at the same moment present the same
   * token. The second presenter within this window gets one successor, once. It also
   * covers the webapp's retry after a response that was rotated but timed out (8 s
   * client timeout + 2 s retry delay), so a slow network never ends a healthy session.
   */
  refreshReuseGraceMs: 30_000,
  /** 5 wrong passwords pause logging in for 15 minutes. */
  maxFailedLogIns: 5,
  failureWindowMs: 15 * MINUTE_MS,
  lockDurationMs: 15 * MINUTE_MS,
  /** Email verification: a 6-digit code valid 24 hours, a new one every 60 seconds. */
  verificationCodeLength: 6,
  verificationCodeTtlMs: 24 * HOUR_MS,
  verificationResendCooldownMs: MINUTE_MS,
  /** 5 wrong codes, then "Wait 10 minutes". */
  maxVerificationAttempts: 5,
  verificationLockMs: 10 * MINUTE_MS,
  /** Reset links work once and expire after 10 minutes (the webapp counts this down). */
  resetLinkTtlMs: 10 * MINUTE_MS,
  maxResetEmailsPerHour: 3,
} as const;

/** Password rule shared with the webapp: 8+ characters, a letter, a number, a special character. */
export const CANDIDATE_PASSWORD_RULES = {
  minLength: 8,
  maxLength: 128,
  letter: /\p{L}/u,
  /** Decimal digits only, as in the webapp (src/features/authentication/lib/password.ts). */
  number: /\p{Nd}/u,
  /** Anything that is not a letter, digit or space. */
  special: /[^\p{L}\p{Nd}\s]/u,
} as const;

export const CANDIDATE_AUTH_ERROR_CODES = {
  emailAlreadyRegistered: 'EMAIL_ALREADY_REGISTERED',
  invalidCredentials: 'INVALID_CREDENTIALS',
  accountLocked: 'ACCOUNT_LOCKED',
  accountSuspended: 'ACCOUNT_SUSPENDED',
  accountBlocked: 'ACCOUNT_BLOCKED',
  codeIncorrect: 'CODE_INCORRECT',
  codeAttemptsExceeded: 'CODE_ATTEMPTS_EXCEEDED',
  resendTooSoon: 'RESEND_TOO_SOON',
  emailAlreadyVerified: 'EMAIL_ALREADY_VERIFIED',
  resetLinkInvalid: 'RESET_LINK_INVALID',
  passwordIncorrect: 'PASSWORD_INCORRECT',
  ssoEmailHasPassword: 'SSO_EMAIL_HAS_PASSWORD',
  ssoFailed: 'SSO_FAILED',
  ssoUnavailable: 'SSO_UNAVAILABLE',
} as const;
