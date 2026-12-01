import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../../common/swagger/api-docs';

// Errors of the admin authentication endpoints, for the OpenAPI document.
// Codes and statuses mirror admin-auth.errors.ts and the dashboard contract.

const example = (iso: string): string => iso;

export const ADMIN_AUTH_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'A field is missing, malformed, or not allowed.',
  },
  rateLimited: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: 'RATE_LIMITED',
    message: 'Too many requests. Try again shortly.',
    when: 'Too many requests from this client, or too many new codes for this account (5 per hour).',
  },
  invalidCredentials: {
    status: HttpStatus.UNAUTHORIZED,
    code: 'INVALID_CREDENTIALS',
    message: 'Incorrect email or password.',
    when: 'Wrong email or password (never says which).',
    meta: { attemptsRemaining: 2 },
  },
  accountLocked: {
    status: HttpStatus.LOCKED,
    code: 'ACCOUNT_LOCKED',
    message: 'Too many failed attempts. This account is temporarily locked.',
    when: '5 failed attempts; locked for 15 minutes.',
    meta: { lockedUntil: example('2026-12-01T10:23:00.000Z') },
  },
  accessDenied: {
    status: HttpStatus.FORBIDDEN,
    code: 'ADMIN_ACCESS_DENIED',
    message: 'This account cannot use the admin console.',
    when: 'Correct password, but the account has no admin role or is disabled.',
    meta: {
      reason: 'NO_ADMIN_ROLE',
      email: 'new.staff@studipod.com',
      attemptedAt: example('2026-12-01T10:08:00.000Z'),
      accessRequestToken: 'eyJhbGciOiJIUzUxMiJ9…',
    },
  },
  codeIncorrect: {
    status: HttpStatus.BAD_REQUEST,
    code: 'CODE_INCORRECT',
    message: 'That code is not right.',
    when: 'Wrong 6-digit code.',
    meta: { attemptsRemaining: 3 },
  },
  codeExpired: {
    status: HttpStatus.GONE,
    code: 'CODE_EXPIRED',
    message: 'This code has expired. Request a new one.',
    when: 'The code is older than 10 minutes.',
  },
  challengeExpired: {
    status: HttpStatus.GONE,
    code: 'CHALLENGE_EXPIRED',
    message: 'Sign in again to get a new code.',
    when: 'Unknown, already used or replaced challenge, or no attempts left.',
  },
  resendTooSoon: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: 'RESEND_TOO_SOON',
    message: 'Wait a moment before requesting another code.',
    when: 'Within 45 seconds of the last code.',
    meta: { resendAvailableAt: example('2026-12-01T10:09:45.000Z') },
  },
  unauthenticated: {
    status: HttpStatus.UNAUTHORIZED,
    code: 'UNAUTHENTICATED',
    message: 'Your session has ended. Sign in again.',
    when: 'No valid refresh cookie: signed out, idle for 24 hours, revoked, or a reused token.',
  },
  forbiddenOrigin: {
    status: HttpStatus.FORBIDDEN,
    code: 'FORBIDDEN',
    message: 'This request must come from the admin dashboard.',
    when: 'Missing or unknown Origin, or no X-Request-Id header.',
  },
  resetLinkInvalid: {
    status: HttpStatus.GONE,
    code: 'RESET_LINK_INVALID',
    message: 'This link has expired or has already been used.',
    when: 'The link is unknown, used, expired, or the account is disabled.',
  },
  passwordPolicy: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: 'PASSWORD_POLICY_VIOLATION',
    message: 'Choose a different password.',
    when: 'Rule broken: TOO_SHORT, TOO_LONG, NO_UPPERCASE, NO_SPECIAL_CHARACTER, CONTAINS_PERSONAL_INFO or BREACHED.',
    meta: { rule: 'NO_SPECIAL_CHARACTER' },
  },
  accessRequestInvalid: {
    status: HttpStatus.GONE,
    code: 'ACCESS_REQUEST_INVALID',
    message: 'Sign in again to request access.',
    when: 'The token is invalid or expired (30 minutes), or the account already has a role.',
  },
} satisfies Record<string, DocumentedError>;
