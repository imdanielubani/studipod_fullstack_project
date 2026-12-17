import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../../common/swagger/api-docs';
import { ADMIN_EMAILS_DOC_ERRORS } from '../emails/admin-emails.docs';
import { ADMIN_GROUPS_ERROR_CODES as CODES } from './admin-groups.constants';

export const ADMIN_GROUPS_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'A filter isn’t offered, the search is over 100 characters, the reason is empty or over 1000 characters, or a resolution note is empty or over 500 characters. `details[]` names the field.',
  },
  unauthenticated: ADMIN_EMAILS_DOC_ERRORS.unauthenticated,
  rateLimited: ADMIN_EMAILS_DOC_ERRORS.rateLimited,
  forbidden: {
    status: HttpStatus.FORBIDDEN,
    code: 'FORBIDDEN',
    message: 'You do not have permission to do this.',
    when: 'Missing groups.view (reading) or groups.manage (changes). `meta.required` lists them.',
    meta: { required: ['groups.manage'] },
  },
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'We couldn’t find this group.',
    when: 'Unknown or malformed group id, the person isn’t in the group, or the report isn’t about this group.',
  },
  invalidState: {
    status: HttpStatus.CONFLICT,
    code: CODES.invalidState,
    message: 'This can’t be done in the group’s current state.',
    when: 'Suspending a group that isn’t active, restoring one that isn’t suspended, changing a deleted group, removing the group admin (change the group admin first) or choosing the current group admin again.',
  },
  alreadyResolved: {
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyResolved,
    message: 'This report was already resolved.',
    when: 'Resolving a group report that is already resolved.',
  },
} as const satisfies Record<string, DocumentedError>;
