import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../../common/swagger/api-docs';
import { ADMIN_EMAILS_DOC_ERRORS } from '../emails/admin-emails.docs';
import { ADMIN_BELL_ERROR_CODES as CODES, ADMIN_BELL_RULES as RULES } from './admin-bell.constants';

export const ADMIN_BELL_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: `\`before\` isn’t a notice id, or \`limit\` isn’t 1 to ${RULES.maxPageSize}. \`details[]\` names the field.`,
  },
  unauthenticated: ADMIN_EMAILS_DOC_ERRORS.unauthenticated,
  rateLimited: ADMIN_EMAILS_DOC_ERRORS.rateLimited,
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'We couldn’t find this notification.',
    when: 'No such notice in this administrator’s bell.',
  },
} as const satisfies Record<string, DocumentedError>;
