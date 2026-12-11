import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';

// Errors of the candidate authentication endpoints, for the OpenAPI document.
// Codes and statuses mirror candidate-auth.errors.ts and the shared guards.

const example = (iso: string): string => iso;

export const CANDIDATE_AUTH_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'A field is missing, malformed or not allowed. A weak new password is reported here, per rule (`details[].field` is `password`).',
  },
  unauthenticated: {
    status: HttpStatus.UNAUTHORIZED,
    code: 'UNAUTHENTICATED',
    message: 'Your session has ended. Log in again.',
    when: 'No valid refresh cookie or access token: never logged in, logged out, unused for 30 days, revoked, a reused token, or a suspended account.',
  },
  forbiddenOrigin: {
    status: HttpStatus.FORBIDDEN,
    code: 'FORBIDDEN',
    message: 'This request must come from a StudiPod app.',
    when: 'Missing or unknown Origin, or no X-Request-Id header.',
  },
  rateLimited: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: 'RATE_LIMITED',
    message: 'Too many requests. Try again shortly.',
    when: 'Too many requests from this client.',
  },
  emailAlreadyRegistered: {
    status: HttpStatus.CONFLICT,
    code: 'EMAIL_ALREADY_REGISTERED',
    message: 'This email already has an account.',
    when: 'An account with this email exists (case is ignored).',
  },
  invalidCredentials: {
    status: HttpStatus.UNAUTHORIZED,
    code: 'INVALID_CREDENTIALS',
    message: 'Email or password is incorrect.',
    when: 'Unknown email or wrong password (the same answer for both). `meta.attemptsRemaining` before the pause.',
    meta: { attemptsRemaining: 3 },
  },
  accountLocked: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: 'ACCOUNT_LOCKED',
    message: 'Too many wrong passwords. Logging in is paused for a while.',
    when: '5 wrong passwords: paused for 15 minutes until `meta.lockedUntil`.',
    meta: { lockedUntil: example('2026-12-02T10:30:00.000Z') },
  },
  accountSuspended: {
    status: HttpStatus.FORBIDDEN,
    code: 'ACCOUNT_SUSPENDED',
    message: 'This account is suspended. Contact StudiPod support.',
    when: 'The password is correct but StudiPod suspended the account.',
  },
  accountBlocked: {
    status: HttpStatus.FORBIDDEN,
    code: 'ACCOUNT_BLOCKED',
    message: 'This account is blocked. Contact StudiPod support.',
    when: 'The password is correct but an administrator blocked the account.',
  },
  codeIncorrect: {
    status: HttpStatus.BAD_REQUEST,
    code: 'CODE_INCORRECT',
    message: 'That code isn’t right.',
    when: 'Wrong code (`meta.reason` INCORRECT) or an expired one (EXPIRED: send a new one). `meta.attemptsRemaining` before the 10-minute wait.',
    meta: { attemptsRemaining: 4, reason: 'INCORRECT' },
  },
  codeAttemptsExceeded: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: 'CODE_ATTEMPTS_EXCEEDED',
    message: 'Too many wrong codes. Wait 10 minutes, then try again.',
    when: '5 wrong codes: no code is accepted until `meta.retryAt`.',
    meta: { retryAt: example('2026-12-02T10:25:00.000Z') },
  },
  resendTooSoon: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: 'RESEND_TOO_SOON',
    message: 'Wait a moment before sending another code.',
    when: 'Less than 60 seconds since the last code. Try again at `meta.resendAvailableAt`.',
    meta: { resendAvailableAt: example('2026-12-02T10:16:00.000Z') },
  },
  emailAlreadyVerified: {
    status: HttpStatus.CONFLICT,
    code: 'EMAIL_ALREADY_VERIFIED',
    message: 'This email is already verified.',
    when: 'Nothing to resend: the email is verified.',
  },
  resetLinkInvalid: {
    status: HttpStatus.GONE,
    code: 'RESET_LINK_INVALID',
    message: 'This link has expired or was already used. Ask for a new one.',
    when: 'Unknown, used or expired (after 10 minutes) reset link.',
  },
  passwordIncorrect: {
    status: HttpStatus.FORBIDDEN,
    code: 'PASSWORD_INCORRECT',
    message: 'Password is incorrect.',
    when: 'The password typed to confirm the deactivation request is wrong (counts toward the 5-try pause).',
  },
  ssoEmailHasPassword: {
    status: HttpStatus.CONFLICT,
    code: 'SSO_EMAIL_HAS_PASSWORD',
    message: 'This email already has a password. Log in with your email and password.',
    when: 'The Google / Apple email belongs to an account with a password. `meta.email` prefills Log in.',
    meta: { email: 'amara.okafor@example.com' },
  },
  ssoFailed: {
    status: HttpStatus.UNAUTHORIZED,
    code: 'SSO_FAILED',
    message: 'We couldn’t confirm that sign-in. Try again.',
    when: 'The provider did not confirm the sign-in. `meta.reason`: INVALID_CODE (Google refused the code: used, expired, or for another client), INVALID_TOKEN (the ID token is invalid, expired, revoked or for another app), UNSUPPORTED_PROVIDER (a Firebase token not from Apple), NO_EMAIL (no email shared) or EMAIL_NOT_VERIFIED.',
    meta: { reason: 'INVALID_TOKEN' },
  },
  ssoUnavailable: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: 'SSO_UNAVAILABLE',
    message: 'Google and Apple sign-in aren’t available right now.',
    when: 'The provider is not configured on this server (Google: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET; Apple: FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY), Google rejected the configured client ID or secret, or Google could not be reached or rate limited the server. Try again later.',
  },
} as const satisfies Record<string, DocumentedError>;
