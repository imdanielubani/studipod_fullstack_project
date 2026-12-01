import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../../../common/swagger/api-docs';
import { ADMIN_AUTH_DOC_ERRORS } from '../admin-auth.docs';

// Errors of the /admin/me endpoints, for the OpenAPI document.
// Codes and statuses mirror admin-account.errors.ts and the dashboard contract
// (studipod-admin-dashboard/docs/api/admin-account-contract.md).

const { validation, rateLimited, passwordPolicy, accountLocked } = ADMIN_AUTH_DOC_ERRORS;

export const ADMIN_ACCOUNT_DOC_ERRORS = {
  validation,
  rateLimited,
  passwordPolicy: { ...passwordPolicy, when: `New password: ${passwordPolicy.when}` },
  accountLocked: {
    ...accountLocked,
    when: '5 wrong current passwords (shared with sign-in failures); locked for 15 minutes.',
  },
  unauthenticated: {
    status: HttpStatus.UNAUTHORIZED,
    code: 'UNAUTHENTICATED',
    message: 'Your session has ended. Sign in again.',
    when: 'Missing, expired or revoked access token.',
  },
  currentPasswordIncorrect: {
    status: HttpStatus.BAD_REQUEST,
    code: 'INVALID_CREDENTIALS',
    message: 'Your current password is not right.',
    when: 'Wrong current password. 400, not 401: the session stays signed in.',
    meta: { attemptsRemaining: 3 },
  },
  sessionNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'This session was not found.',
    when: 'No session with this ID belongs to you.',
  },
  currentSession: {
    status: HttpStatus.CONFLICT,
    code: 'CURRENT_SESSION',
    message: 'This is the session you are using. Use Sign out instead.',
    when: 'The ID is the session making the request.',
  },
  signInEventNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'This sign-in attempt was not found.',
    when: 'Not one of your failed sign-in attempts from the last 30 days.',
  },
  photoMissing: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Send one image file in the "photo" field of a multipart/form-data request.',
    when: 'No file in the "photo" field, or extra fields or files.',
  },
  photoTooLarge: {
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    code: 'PHOTO_TOO_LARGE',
    message: 'This photo is too large.',
    when: 'The file is over 5 MB.',
    meta: { maxBytes: 5242880 },
  },
  photoInvalid: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: 'PHOTO_INVALID',
    message: 'Use a JPG, PNG or WebP image.',
    when: 'Not a readable image (NOT_AN_IMAGE), not JPG, PNG or WebP (UNSUPPORTED_FORMAT), or shorter side under 128 px (TOO_SMALL, with minDimension).',
    meta: { reason: 'UNSUPPORTED_FORMAT' },
  },
  storageUnavailable: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: 'SERVICE_UNAVAILABLE',
    message: 'Photo uploads are not available right now.',
    when: 'File storage is not configured on this server.',
  },
} satisfies Record<string, DocumentedError>;
