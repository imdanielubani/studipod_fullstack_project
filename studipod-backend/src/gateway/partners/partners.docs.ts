import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import { ONBOARDING_DOC_ERRORS } from '../onboarding/onboarding.docs';
import { PARTNERS_ERROR_CODES as CODES } from './partners.constants';

// Errors of the Find partners endpoints, for the OpenAPI document.

export const PARTNERS_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'A field is missing or not allowed, the exam is not one of the candidate’s, or the note is longer than the limit. `details[]` names the field.',
  },
  unauthenticated: ONBOARDING_DOC_ERRORS.unauthenticated,
  rateLimited: ONBOARDING_DOC_ERRORS.rateLimited,
  emailNotVerified: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.emailNotVerified,
    message: 'Verify your email to connect with partners.',
    when: 'The candidate’s email address isn’t verified yet.',
  },
  limitReached: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.limitReached,
    message: 'You’ve reached this week’s request limit.',
    when: 'The weekly allowance is used up. `meta` holds `limit`, `used` and `resetsAt`.',
    meta: { limit: 5, used: 5, resetsAt: '2026-12-14T00:00:00.000Z' },
  },
  alreadyConnected: {
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyConnected,
    message: 'You’re already partners.',
    when: 'The two candidates are already partners, whichever exam they connected on.',
  },
  alreadyRequested: {
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyRequested,
    message: 'There’s already a request between you waiting for a reply.',
    when: 'A pending request exists between them, sent either way and on any exam.',
  },
  cooldown: {
    status: HttpStatus.CONFLICT,
    code: CODES.cooldown,
    message: 'You can ask this person again later.',
    when: 'They declined this candidate recently. `meta.availableAt` says when asking again is allowed.',
    meta: { availableAt: '2027-01-10T09:30:00.000Z' },
  },
  partnerNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.partnerNotFound,
    message: 'We couldn’t find this person.',
    when: 'No such candidate, or they can’t be shown (blocked, hidden, not preparing for a shared exam, or not a partner).',
  },
  requestNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.requestNotFound,
    message: 'We couldn’t find this request.',
    when: 'No request with this id that this candidate may answer or withdraw.',
  },
  requestNotPending: {
    status: HttpStatus.CONFLICT,
    code: CODES.requestNotPending,
    message: 'This request has already been answered or has expired.',
    when: 'The request is no longer waiting for a reply.',
  },
} as const satisfies Record<string, DocumentedError>;
