import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import { MODERATION_ERROR_CODES as CODES } from '../../modules/moderation/moderation.constants';
import { CANDIDATE_AUTH_DOC_ERRORS } from '../candidate-auth/candidate-auth.docs';
import { ONBOARDING_DOC_ERRORS } from '../onboarding/onboarding.docs';

// Errors of the webapp Moderation endpoints, for the OpenAPI document.

export const MODERATION_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'The appeal message is shorter than 10 or longer than 1000 characters, or an id is malformed.',
  },
  unauthenticated: ONBOARDING_DOC_ERRORS.unauthenticated,
  rateLimited: ONBOARDING_DOC_ERRORS.rateLimited,
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'We couldn’t find this decision.',
    when: 'No decision with this id about the candidate.',
  },
  appealClosed: {
    status: HttpStatus.CONFLICT,
    code: CODES.appealClosed,
    message: 'This decision can no longer be appealed.',
    when: 'The 14 days have passed, or the decision was already changed. On the public link, meta.supportEmail says where to contact support.',
  },
  alreadyAppealed: {
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyAppealed,
    message: 'You’ve already appealed this decision.',
    when: 'Each decision can be appealed once.',
  },
  invalidToken: {
    status: HttpStatus.BAD_REQUEST,
    code: CODES.invalidToken,
    message: 'This appeal link isn’t valid any more.',
    when: 'The link is unknown, older than 14 days, or the decision was changed. meta.supportEmail says where to contact support.',
  },
  forbiddenOrigin: CANDIDATE_AUTH_DOC_ERRORS.forbiddenOrigin,
} as const satisfies Record<string, DocumentedError>;
