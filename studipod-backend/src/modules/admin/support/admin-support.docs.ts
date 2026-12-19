import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../../common/swagger/api-docs';
import { ADMIN_EMAILS_DOC_ERRORS } from '../emails/admin-emails.docs';
import { ADMIN_SUPPORT_ERROR_CODES as CODES } from './admin-support.constants';

export const ADMIN_SUPPORT_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'A filter isn’t offered, the search is over 100 characters, a date isn’t YYYY-MM-DD, a reply or note is empty or over 5,000 characters, or a change names nothing to change. `details[]` names the field.',
  },
  unauthenticated: ADMIN_EMAILS_DOC_ERRORS.unauthenticated,
  rateLimited: ADMIN_EMAILS_DOC_ERRORS.rateLimited,
  forbidden: {
    status: HttpStatus.FORBIDDEN,
    code: 'FORBIDDEN',
    message: 'You do not have permission to do this.',
    when: 'Missing tickets.view (reading), tickets.reply (replies, notes, status, priority and category) or tickets.assign (assigning). `meta.required` lists them.',
    meta: { required: ['tickets.reply'] },
  },
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'We couldn’t find this ticket.',
    when: 'Unknown or malformed ticket id, or the message has no screenshot.',
  },
  invalidAssignee: {
    status: HttpStatus.CONFLICT,
    code: CODES.invalidAssignee,
    message: 'Choose an active administrator who can answer support tickets.',
    when: 'The administrator doesn’t exist, is disabled, or their role doesn’t include tickets.reply.',
  },
} as const satisfies Record<string, DocumentedError>;
