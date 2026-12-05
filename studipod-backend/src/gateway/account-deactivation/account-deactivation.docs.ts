import { HttpStatus } from '@nestjs/common';
import { CANDIDATE_AUTH_DOC_ERRORS } from '../candidate-auth/candidate-auth.docs';
import { ONBOARDING_DOC_ERRORS } from '../onboarding/onboarding.docs';
import { ACCOUNT_DEACTIVATION_ERROR_CODES } from './account-deactivation.errors';

// Errors of the account deactivation endpoints, for the OpenAPI document.

export const ACCOUNT_DEACTIVATION_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'An unknown reason, or details longer than 1,000 characters (`details[]` per field).',
  },
  unauthenticated: ONBOARDING_DOC_ERRORS.unauthenticated,
  rateLimited: ONBOARDING_DOC_ERRORS.rateLimited,
  passwordIncorrect: {
    ...CANDIDATE_AUTH_DOC_ERRORS.passwordIncorrect,
    when: 'The account has a password and it was missing or wrong (counts toward the 5-try pause).',
  },
  accountLocked: CANDIDATE_AUTH_DOC_ERRORS.accountLocked,
  alreadyRequested: {
    status: HttpStatus.CONFLICT,
    code: ACCOUNT_DEACTIVATION_ERROR_CODES.alreadyRequested,
    message: 'You already asked to delete your account. We’ll answer soon.',
    when: 'A request is already waiting. `meta.answerBy` is when StudiPod answers by.',
    meta: { answerBy: '2026-12-03T09:12:00.000Z' },
  },
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'There’s no request to cancel.',
    when: 'No request is waiting (never asked, already answered or already cancelled).',
  },
} as const;
