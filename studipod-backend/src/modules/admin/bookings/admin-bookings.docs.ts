import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../../common/swagger/api-docs';
import { ADMIN_EMAILS_DOC_ERRORS } from '../emails/admin-emails.docs';
import { ADMIN_BOOKINGS_ERROR_CODES as CODES } from './admin-bookings.constants';

export const ADMIN_BOOKINGS_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: '`details[]` names each field and why: `range` (outside its limits), `order` (lengths not ascending, or the custom minimum not below the maximum), `unique`, `required` (Private sessions can’t be switched off), `invalid`, or for dates `invalid`, `after_to`, `future`, `too_long`.',
  },
  unauthenticated: ADMIN_EMAILS_DOC_ERRORS.unauthenticated,
  rateLimited: ADMIN_EMAILS_DOC_ERRORS.rateLimited,
  forbidden: {
    status: HttpStatus.FORBIDDEN,
    code: 'FORBIDDEN',
    message: 'You do not have permission to do this.',
    when: 'Missing bookings.view (reading) or bookings.manage (changes). The user Sessions tab also needs users.view. `meta.required` lists them.',
    meta: { required: ['bookings.manage'] },
  },
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'We couldn’t find this.',
    when: 'Unknown or malformed session, participant, dispute or user id.',
  },
  invalidState: {
    status: HttpStatus.CONFLICT,
    code: CODES.invalidState,
    message: 'This can’t be done in the session’s current state.',
    when: 'The session is already over or cancelled, there is no no-show or late cancellation to undo, or the dispute is already resolved.',
  },
} as const satisfies Record<string, DocumentedError>;
