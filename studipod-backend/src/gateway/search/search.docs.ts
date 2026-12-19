import type { DocumentedError } from '../../common/swagger/api-docs';
import { ONBOARDING_DOC_ERRORS } from '../onboarding/onboarding.docs';

// Errors of the webapp global search, for the OpenAPI document.

export const SEARCH_DOC_ERRORS = {
  validation: {
    ...ONBOARDING_DOC_ERRORS.validation,
    when: '`q` is shorter than 2 or longer than 100 characters after trimming, `types` names an unknown section, `limit` is outside 1 to 20, or `cursor` is malformed or sent with more than one section (`details[].field` says which).',
  },
  unauthenticated: ONBOARDING_DOC_ERRORS.unauthenticated,
  rateLimited: ONBOARDING_DOC_ERRORS.rateLimited,
} as const satisfies Record<string, DocumentedError>;
