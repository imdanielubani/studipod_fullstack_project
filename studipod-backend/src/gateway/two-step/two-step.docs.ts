import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import { ACCOUNT_DOC_ERRORS } from '../account/account.docs';
import { CANDIDATE_AUTH_DOC_ERRORS } from '../candidate-auth/candidate-auth.docs';

// Errors of the two-step endpoints, for the OpenAPI document. Mirrors two-step.errors.ts.

export const TWO_STEP_DOC_ERRORS = {
  validation: CANDIDATE_AUTH_DOC_ERRORS.validation,
  unauthenticated: CANDIDATE_AUTH_DOC_ERRORS.unauthenticated,
  forbiddenOrigin: CANDIDATE_AUTH_DOC_ERRORS.forbiddenOrigin,
  rateLimited: CANDIDATE_AUTH_DOC_ERRORS.rateLimited,
  accountSuspended: CANDIDATE_AUTH_DOC_ERRORS.accountSuspended,
  accountBlocked: CANDIDATE_AUTH_DOC_ERRORS.accountBlocked,
  passwordIncorrect: ACCOUNT_DOC_ERRORS.passwordIncorrect,
  accountLocked: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: 'ACCOUNT_LOCKED',
    message: 'Too many wrong passwords. Logging in is paused for a while.',
    when: '5 wrong codes (or passwords, where asked) for the account: code checks are paused for 15 minutes until `meta.lockedUntil`.',
    meta: { lockedUntil: '2026-12-19T10:30:00.000Z' },
  },
  alreadyOn: {
    status: HttpStatus.CONFLICT,
    code: 'TWO_STEP_ALREADY_ON',
    message: 'Two-step verification is already on. Turn it off first to set it up again.',
    when: 'Setting up while two-step is on. Turn it off first; re-enrolling always starts a fresh set-up.',
  },
  notOn: {
    status: HttpStatus.CONFLICT,
    code: 'TWO_STEP_NOT_ON',
    message: 'Two-step verification is off for this account.',
    when: 'Turning off, or making new recovery codes, while two-step is off.',
  },
  setupExpired: {
    status: HttpStatus.GONE,
    code: 'TWO_STEP_SETUP_EXPIRED',
    message: 'This set-up has expired. Start again to get a new key.',
    when: 'No set-up in progress, or it is more than 15 minutes old.',
  },
  codeIncorrect: {
    status: HttpStatus.BAD_REQUEST,
    code: 'TWO_STEP_CODE_INCORRECT',
    message: 'That code isn’t right.',
    when: 'A wrong, old or already used authenticator code, or an unknown or used recovery code. `meta.attemptsRemaining` before the 15-minute pause.',
    meta: { attemptsRemaining: 3 },
  },
  confirmationRequired: {
    status: HttpStatus.BAD_REQUEST,
    code: 'TWO_STEP_CONFIRMATION_REQUIRED',
    message: 'Enter a code from your authenticator app or a recovery code.',
    when: 'Neither of the confirmations this action needs was sent. `meta.needs` is `code` or `code-or-password`.',
    meta: { needs: 'code' },
  },
  challengeInvalid: {
    status: HttpStatus.UNAUTHORIZED,
    code: 'TWO_STEP_CHALLENGE_INVALID',
    message: 'This log-in has expired. Log in again.',
    when: 'The challenge token is unknown, older than 5 minutes, already used, or had 5 wrong codes.',
  },
} as const satisfies Record<string, DocumentedError>;
