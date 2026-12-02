import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';

// Errors of the candidate authentication endpoints, for the OpenAPI document.
// Codes and statuses mirror candidate-auth.errors.ts and the shared guards.

export const CANDIDATE_AUTH_DOC_ERRORS = {
  unauthenticated: {
    status: HttpStatus.UNAUTHORIZED,
    code: 'UNAUTHENTICATED',
    message: 'Your session has ended. Log in again.',
    when: 'No valid refresh cookie: never signed in, signed out, unused for 30 days, revoked, a reused token, or a suspended account.',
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
} as const satisfies Record<string, DocumentedError>;
