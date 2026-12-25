import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import { ADMIN_USERS_DOC_ERRORS } from '../admin/users/admin-users.docs';
import { ADMIN_AUTH_DOC_ERRORS } from '../authentication/admin/admin-auth.docs';
import { LEGAL_ERROR_CODES as CODES, LEGAL_RULES as RULES } from './legal.constants';

export const LEGAL_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'A title is empty or too long, a body is empty, a note is too long or a page is out of range. `details` names the field.',
  },
  unauthenticated: {
    status: HttpStatus.UNAUTHORIZED,
    code: 'UNAUTHENTICATED',
    message: 'Your session has ended. Sign in again.',
    when: 'No valid admin access token.',
  },
  forbidden: {
    status: HttpStatus.FORBIDDEN,
    code: 'FORBIDDEN',
    message: 'You do not have permission to do this.',
    when: 'Missing legal.view (reading) or legal.manage (drafts, publishing, restoring). `meta.required` lists them.',
    meta: { required: ['legal.manage'] },
  },
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'We couldn’t find this document.',
    when: 'Unknown document key (terms, privacy, cookies, community, acceptable-use), or no such version.',
  },
  publicNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'We couldn’t find this document.',
    when: 'Unknown document key, or nothing published yet.',
  },
  tooLarge: {
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    code: CODES.tooLarge,
    message: 'This document is too long. Keep it under 100 KB.',
    when: `The body is over ${RULES.bodyMaxBytes} bytes (UTF-8). \`meta.bytes\` and \`meta.maxBytes\` say by how much.`,
    meta: { bytes: 120000, maxBytes: RULES.bodyMaxBytes },
  },
  draftChanged: {
    status: HttpStatus.CONFLICT,
    code: CODES.draftChanged,
    message: 'Someone else changed this draft. Reload it to see their changes.',
    when: 'The revision sent is not the current one. `meta.revision` is the current revision.',
    meta: { revision: 6 },
  },
  nothingToPublish: {
    status: HttpStatus.CONFLICT,
    code: CODES.nothingToPublish,
    message: 'The draft is the same as the published version.',
    when: 'The draft has no changes from what candidates read.',
  },
  cannotNotify: {
    status: HttpStatus.BAD_REQUEST,
    code: CODES.cannotNotify,
    message: 'Candidates can only be told about changes to the Terms and the Privacy policy.',
    when: '`notifyUsers` was true for another document.',
  },
  codeIncorrect: ADMIN_USERS_DOC_ERRORS.codeIncorrect,
  codeExpired: ADMIN_USERS_DOC_ERRORS.codeExpired,
  challengeExpired: ADMIN_USERS_DOC_ERRORS.challengeExpired,
  resendTooSoon: ADMIN_USERS_DOC_ERRORS.resendTooSoon,
  accountLocked: {
    ...ADMIN_AUTH_DOC_ERRORS.accountLocked,
    when: 'Too many wrong codes: the administrator is signed out everywhere and locked for 15 minutes.',
  },
  rateLimited: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: 'RATE_LIMITED',
    message: 'Too many requests. Try again shortly.',
    when: 'Too many requests from this address.',
  },
} satisfies Record<string, DocumentedError>;
