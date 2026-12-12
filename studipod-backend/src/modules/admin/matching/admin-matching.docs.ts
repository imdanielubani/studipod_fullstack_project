import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../../common/swagger/api-docs';
import { ADMIN_EMAILS_DOC_ERRORS } from '../emails/admin-emails.docs';

export const ADMIN_MATCHING_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: '`details[]` names each field and why: `range` (outside its limits), `sum` (weights don’t add up to 100), `order` (ratings not Excellent > Very good > Good), `below_good` (the minimum score isn’t below Good), `must_include_best`, `unique` or `invalid`.',
  },
  unauthenticated: ADMIN_EMAILS_DOC_ERRORS.unauthenticated,
  rateLimited: ADMIN_EMAILS_DOC_ERRORS.rateLimited,
  forbidden: {
    status: HttpStatus.FORBIDDEN,
    code: 'FORBIDDEN',
    message: 'You do not have permission to do this.',
    when: 'Missing matching.view (reading) or matching.manage (changes). The user Matching tab also needs users.view. `meta.required` lists them.',
    meta: { required: ['matching.manage'] },
  },
  userNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'We couldn’t find this user.',
    when: 'Unknown or malformed user id.',
  },
} as const satisfies Record<string, DocumentedError>;
