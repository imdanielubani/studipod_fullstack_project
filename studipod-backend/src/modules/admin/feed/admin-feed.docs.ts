import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../../common/swagger/api-docs';
import { ADMIN_AUTH_DOC_ERRORS } from '../../authentication/admin/admin-auth.docs';
import { ADMIN_EMAILS_DOC_ERRORS } from '../emails/admin-emails.docs';
import { ADMIN_USERS_DOC_ERRORS } from '../users/admin-users.docs';
import { FEED_ERROR_CODES as CODES } from './admin-feed.constants';

// Errors of admin Feed, for the OpenAPI document.

export const ADMIN_FEED_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: '`details[]` names each field: a missing or too long reason, a pause length other than 3, 7, 14 or 30 days, an end date that isn’t after today or is more than a year away, a decision the item can’t get, an unknown tab or filter, or a malformed id.',
  },
  unauthenticated: ADMIN_EMAILS_DOC_ERRORS.unauthenticated,
  rateLimited: ADMIN_EMAILS_DOC_ERRORS.rateLimited,
  forbidden: {
    status: HttpStatus.FORBIDDEN,
    code: 'FORBIDDEN',
    message: 'You do not have permission to do this.',
    when: 'Missing feed.view (reading), feed.act (hide, remove, restore, comments, photos, decisions), feed.review (approve or decline held posts) or feed.posting_access (pauses). `meta.required` lists them.',
    meta: { required: ['feed.act'] },
  },
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'We couldn’t find this item.',
    when: 'Unknown or malformed post, reel, comment, photo, candidate or pause id, or a post asked for as a reel.',
  },
  invalidState: {
    status: HttpStatus.CONFLICT,
    code: CODES.invalidState,
    message: 'Only live items can be hidden.',
    when: 'The item isn’t in a status the change starts from (hide or remove a live item, unhide a hidden one, restore a removed one, approve or decline a held one), the photo already has a description, or the pause already ended.',
  },
  alreadyDecided: {
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyDecided,
    message: 'Nothing is waiting for a decision on this item.',
    when: 'Decide and dismiss need a live item with open reports; someone else may have decided first.',
  },
  notAllowed: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.notAllowed,
    message: 'You no longer have permission to do this.',
    when: 'The permission the change needs was taken away between asking for the code and confirming it.',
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
