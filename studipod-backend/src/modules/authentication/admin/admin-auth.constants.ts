const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;

/**
 * Administrator sign-in rules confirmed for the admin console.
 * The dashboard copy depends on these values; change both together
 * (studipod-admin-dashboard/docs/api/admin-authentication-contract.md).
 */
export const ADMIN_AUTH_RULES = {
  codeLength: 6,
  codeTtlMs: 10 * MINUTE_MS,
  resendCooldownMs: 45 * SECOND_MS,
  maxCodeAttempts: 5,
  maxResends: 5,
  /** New challenges (correct passwords) per account per hour; caps code guessing. */
  maxChallengesPerHour: 5,
  /** The challenge (password step) must be completed within this time. */
  challengeTtlMs: 30 * MINUTE_MS,

  maxFailedSignIns: 5,
  lockDurationMs: 15 * MINUTE_MS,
  /** Failed sign-ins older than this no longer count towards a lock. */
  failureWindowMs: 15 * MINUTE_MS,

  passwordMinLength: 12,
  passwordMaxLength: 128,
  /** Shortest name or email fragment treated as personal information in a password. */
  personalInfoMinLength: 3,

  resetTokenTtlMs: 30 * MINUTE_MS,
  /** Setup links for new administrators last as long as invitations. */
  setupLinkTtlMs: 72 * HOUR_MS,
  maxResetEmailsPerHour: 5,

  accessRequestTokenTtlMs: 30 * MINUTE_MS,
  /**
   * Two tabs refreshing at the same moment present the same token; the second
   * one inside this window is not treated as token theft.
   */
  refreshReuseGraceMs: 10 * SECOND_MS,
} as const;

export const ADMIN_AUTH_ERROR_CODES = {
  invalidCredentials: 'INVALID_CREDENTIALS',
  accountLocked: 'ACCOUNT_LOCKED',
  accessDenied: 'ADMIN_ACCESS_DENIED',
  codeIncorrect: 'CODE_INCORRECT',
  codeExpired: 'CODE_EXPIRED',
  challengeExpired: 'CHALLENGE_EXPIRED',
  resendTooSoon: 'RESEND_TOO_SOON',
  resetLinkInvalid: 'RESET_LINK_INVALID',
  passwordPolicy: 'PASSWORD_POLICY_VIOLATION',
  accessRequestInvalid: 'ACCESS_REQUEST_INVALID',
  unauthenticated: 'UNAUTHENTICATED',
  rateLimited: 'RATE_LIMITED',
} as const;

export type AccessDeniedReason = 'NOT_STAFF' | 'NO_ADMIN_ROLE';

export type PasswordPolicyRule =
  | 'TOO_SHORT'
  | 'TOO_LONG'
  | 'NO_UPPERCASE'
  | 'NO_SPECIAL_CHARACTER'
  | 'CONTAINS_PERSONAL_INFO'
  | 'BREACHED';

/** Audit log action names for administrator authentication. */
export const ADMIN_AUTH_AUDIT = {
  signInFailed: 'admin.auth.sign_in.failed',
  signInLocked: 'admin.auth.sign_in.locked',
  signInDenied: 'admin.auth.sign_in.denied',
  codeSent: 'admin.auth.sign_in.code_sent',
  codeResent: 'admin.auth.sign_in.code_resent',
  codeFailed: 'admin.auth.sign_in.code_failed',
  challengeRejected: 'admin.auth.sign_in.challenge_rejected',
  challengeLimited: 'admin.auth.sign_in.challenge_limited',
  signedIn: 'admin.auth.sign_in.succeeded',
  refreshReuse: 'admin.auth.refresh.token_reuse',
  signedOut: 'admin.auth.sign_out',
  resetRequested: 'admin.auth.password.reset_requested',
  passwordChanged: 'admin.auth.password.changed',
  passwordRejected: 'admin.auth.password.rejected',
  setupLinkIssued: 'admin.auth.password.setup_link_issued',
  accessRequested: 'admin.auth.access.requested',
  passwordChangeFailed: 'admin.auth.password.change_failed',
} as const;

/** Reasons stored on revoked sessions. */
export const SESSION_REVOKED_REASONS = {
  signedOut: 'SIGNED_OUT',
  idle: 'IDLE_TIMEOUT',
  tokenReuse: 'REFRESH_TOKEN_REUSE',
  passwordChanged: 'PASSWORD_CHANGED',
  accessRemoved: 'ACCESS_REMOVED',
  /** Ended by the administrator from the Security page of another session. */
  signedOutByOwner: 'SIGNED_OUT_BY_OWNER',
} as const;
