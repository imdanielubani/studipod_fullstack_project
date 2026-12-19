import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../../common/swagger/api-docs';

export const ADMIN_USERS_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'A field is missing, malformed or not allowed (for example a block without a reason category).',
  },
  unauthenticated: {
    status: HttpStatus.UNAUTHORIZED,
    code: 'UNAUTHENTICATED',
    message: 'Your session has ended. Sign in again.',
    when: 'No valid admin access token.',
  },
  forbidden: {
    status: HttpStatus.FORBIDDEN,
    code: 'FORBIDDEN',
    message: 'You do not have permission to do this.',
    when: 'Missing users.view (reading) or users.manage (changes). `meta.required` lists them.',
    meta: { required: ['users.manage'] },
  },
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'We couldn’t find this user.',
    when: 'Unknown or malformed user id.',
  },
  notAllowed: {
    status: HttpStatus.CONFLICT,
    code: 'USER_ACTION_NOT_ALLOWED',
    message: 'This account changed. Refresh the page and try again.',
    when: 'The account’s status doesn’t allow this change (for example unblocking someone who isn’t blocked). `meta.status` is the current status.',
    meta: { status: 'ACTIVE' },
  },
  noRequest: {
    status: HttpStatus.CONFLICT,
    code: 'NO_DEACTIVATION_REQUEST',
    message: 'This request was already answered or cancelled.',
    when: 'There is no waiting deactivation request for this account.',
  },
  twoStepNotOn: {
    status: HttpStatus.CONFLICT,
    code: 'TWO_STEP_NOT_ON',
    message: 'Two-step verification is already off for this account.',
    when: '`reset-two-step` for an account without two-step verification on.',
  },
  deactivationBlocked: {
    status: HttpStatus.CONFLICT,
    code: 'DEACTIVATION_BLOCKED',
    message: '1 support ticket is still open.',
    when: 'Support tickets are still open; close them first. `meta.openTickets` lists them.',
    meta: { openTickets: ['TCK-8851'] },
  },
  codeIncorrect: {
    status: HttpStatus.BAD_REQUEST,
    code: 'CODE_INCORRECT',
    message: 'That code is incorrect.',
    when: 'Wrong code. `meta.attemptsRemaining` says how many tries are left before the administrator’s account is locked for 15 minutes.',
    meta: { attemptsRemaining: 4 },
  },
  codeExpired: {
    status: HttpStatus.BAD_REQUEST,
    code: 'CODE_EXPIRED',
    message: 'That code has expired. Send a new one.',
    when: 'The code is older than 10 minutes. Resend, then try again.',
  },
  challengeExpired: {
    status: HttpStatus.GONE,
    code: 'CHALLENGE_EXPIRED',
    message: 'This confirmation has expired. Start again.',
    when: 'Used, replaced by a newer one, started by someone else, out of resends or older than 30 minutes.',
  },
  locked: {
    status: HttpStatus.LOCKED,
    code: 'ACCOUNT_LOCKED',
    message: 'Too many failed attempts. This account is temporarily locked.',
    when: 'The last try was wrong: the administrator is signed out everywhere and can’t sign in until `meta.lockedUntil`.',
    meta: { lockedUntil: '2026-12-05T09:45:00.000Z' },
  },
  resendTooSoon: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: 'RESEND_TOO_SOON',
    message: 'Wait a moment before asking for another code.',
    when: 'Asked again within 45 seconds. `meta.resendAvailableAt` says when.',
    meta: { resendAvailableAt: '2026-12-05T09:28:45.000Z' },
  },
  rateLimited: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: 'RATE_LIMITED',
    message: 'Too many requests. Try again shortly.',
    when: 'Too many requests from this client.',
  },
} as const satisfies Record<string, DocumentedError>;
