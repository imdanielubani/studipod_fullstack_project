import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../../common/swagger/api-docs';
import { ADMIN_EMAILS_DOC_ERRORS } from '../emails/admin-emails.docs';

export const ADMIN_AUDIT_LOGS_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'An area, outcome or target type isn’t offered, a date isn’t YYYY-MM-DD, targetId comes without targetType (or the other way round), the search is over 100 characters or the page is out of range. `details` names the field.',
  },
  unauthenticated: ADMIN_EMAILS_DOC_ERRORS.unauthenticated,
  rateLimited: ADMIN_EMAILS_DOC_ERRORS.rateLimited,
  forbidden: {
    status: HttpStatus.FORBIDDEN,
    code: 'FORBIDDEN',
    message: 'You do not have permission to do this.',
    when: 'Missing audit.view. `meta.required` lists it.',
    meta: { required: ['audit.view'] },
  },
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'We couldn’t find this audit log entry.',
    when: 'Unknown or malformed id.',
  },
} as const satisfies Record<string, DocumentedError>;
