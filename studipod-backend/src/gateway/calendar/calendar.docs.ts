import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import { CANDIDATE_AUTH_DOC_ERRORS } from '../candidate-auth/candidate-auth.docs';
import { CALENDAR_ERROR_CODES as CODES } from '../../modules/calendar/calendar.constants';

// Errors of the calendar endpoints, for the OpenAPI document. Mirrors calendar.errors.ts.

export const CALENDAR_DOC_ERRORS = {
  validation: CANDIDATE_AUTH_DOC_ERRORS.validation,
  unauthenticated: CANDIDATE_AUTH_DOC_ERRORS.unauthenticated,
  forbiddenOrigin: CANDIDATE_AUTH_DOC_ERRORS.forbiddenOrigin,
  rateLimited: CANDIDATE_AUTH_DOC_ERRORS.rateLimited,
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'That calendar isn’t one StudiPod can connect.',
    when: 'The provider in the path is not `google` or `microsoft`.',
  },
  alreadyConnected: {
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyConnected,
    message: 'This calendar is already connected. Disconnect it first to use another account.',
    when: 'The provider is connected and working. A broken connection can be connected again.',
  },
  unavailable: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: CODES.unavailable,
    message: 'This calendar can’t be connected yet.',
    when: 'This server has no OAuth client for the provider (`available` is false).',
  },
} as const satisfies Record<string, DocumentedError>;
