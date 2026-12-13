import type { DocumentedError } from '../../common/swagger/api-docs';
import { ONBOARDING_DOC_ERRORS } from '../onboarding/onboarding.docs';

// Errors of the webapp Home endpoint, for the OpenAPI document.

export const HOME_DOC_ERRORS = {
  unauthenticated: ONBOARDING_DOC_ERRORS.unauthenticated,
  rateLimited: ONBOARDING_DOC_ERRORS.rateLimited,
} as const satisfies Record<string, DocumentedError>;
