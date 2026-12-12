import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../../common/swagger/api-docs';
import { MODERATION_ERROR_CODES as CODES } from '../../moderation/moderation.constants';
import { ADMIN_AUTH_DOC_ERRORS } from '../../authentication/admin/admin-auth.docs';
import { ADMIN_EMAILS_DOC_ERRORS } from '../emails/admin-emails.docs';
import { ADMIN_USERS_DOC_ERRORS } from '../users/admin-users.docs';

// Errors of admin Moderation, for the OpenAPI document.

export const ADMIN_MODERATION_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: '`details[]` names each field: a note, reason or advice too short or long, restrict without days (1, 3, 7, 14 or 30), days on another kind, an unknown administrator, or a malformed id.',
  },
  unauthenticated: ADMIN_EMAILS_DOC_ERRORS.unauthenticated,
  rateLimited: ADMIN_EMAILS_DOC_ERRORS.rateLimited,
  forbidden: {
    status: HttpStatus.FORBIDDEN,
    code: 'FORBIDDEN',
    message: 'You do not have permission to do this.',
    when: 'Missing moderation.view (reading), moderation.manage (changes) or moderation.messages (private messages). `meta.required` lists them.',
    meta: { required: ['moderation.manage'] },
  },
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'We couldn’t find this report.',
    when: 'Unknown or malformed report, appeal or user id.',
  },
  invalidState: {
    status: HttpStatus.CONFLICT,
    code: CODES.invalidState,
    message: 'This report can’t be changed that way now.',
    when: 'The report is closed, not escalated (send back), not decided (close), already escalated, or the appeal was already answered.',
  },
  notAllowed: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.notAllowed,
    message: 'Only a Super Admin can decide an escalated report.',
    when: 'An escalated report needs a Super Admin to decide or send it back; an appeal must be answered by someone other than the administrator who decided; the assignee must hold moderation.manage.',
  },
  alreadyDecided: {
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyDecided,
    message: 'A decision was already saved on this report.',
    when: 'Each report gets one decision.',
  },
  accessRequired: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.accessRequired,
    message: 'Open the private messages first. Access lasts 30 minutes.',
    when: 'No running private-messages access for this administrator on this report.',
  },
  codeIncorrect: ADMIN_USERS_DOC_ERRORS.codeIncorrect,
  codeExpired: ADMIN_USERS_DOC_ERRORS.codeExpired,
  challengeExpired: ADMIN_USERS_DOC_ERRORS.challengeExpired,
  resendTooSoon: ADMIN_USERS_DOC_ERRORS.resendTooSoon,
  accountLocked: {
    ...ADMIN_AUTH_DOC_ERRORS.accountLocked,
    when: 'Too many wrong codes: the administrator is signed out everywhere and locked for 15 minutes.',
  },
} as const satisfies Record<string, DocumentedError>;
