import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../../common/swagger/api-docs';

export const ADMIN_EMAILS_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'A colour, address, link or length is not allowed, or a social network is listed twice. `details` names the field.',
  },
  templateInvalid: {
    status: HttpStatus.BAD_REQUEST,
    code: 'EMAIL_TEMPLATE_INVALID',
    message: 'This placeholder isn’t available in this email.',
    when: '`meta.field` names the field and `meta.problem` says why: UNKNOWN_FIELD, REQUIRED, TOO_LONG (with `meta.maxLength`) or UNKNOWN_VARIABLE (with `meta.variable`).',
    meta: { field: 'subject', problem: 'UNKNOWN_VARIABLE', variable: 'lastName' },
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
    when: 'Missing emails.view (reading) or emails.manage (changes and test emails). `meta.required` lists them.',
    meta: { required: ['emails.manage'] },
  },
  templateNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'We couldn’t find this email.',
    when: 'Unknown template key.',
  },
  audienceNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'Choose candidate or staff emails.',
    when: 'The audience is not `candidate` or `staff`.',
  },
  imageMissing: {
    status: HttpStatus.BAD_REQUEST,
    code: 'IMAGE_MISSING',
    message: 'Send one image file in the "image" field of a multipart/form-data request.',
    when: 'No file, another field, or more than one part.',
  },
  imageTooLarge: {
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    code: 'IMAGE_TOO_LARGE',
    message: 'This image is too large.',
    when: 'Over 5 MB. `meta.maxBytes` is the limit.',
    meta: { maxBytes: 5242880 },
  },
  imageInvalid: {
    status: HttpStatus.BAD_REQUEST,
    code: 'IMAGE_INVALID',
    message: 'This image is too small.',
    when: '`meta.problem`: NOT_AN_IMAGE, UNSUPPORTED_FORMAT (not PNG, JPG or WebP) or TOO_SMALL (with `meta.minWidth` and `meta.minHeight`).',
    meta: { problem: 'TOO_SMALL', minWidth: 600, minHeight: 180 },
  },
  storageUnavailable: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: 'STORAGE_UNAVAILABLE',
    message: 'Image uploads are not available right now.',
    when: 'Image storage is not set up in this environment.',
  },
  testNotSent: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: 'EMAIL_NOT_SENT',
    message: 'We couldn’t send the test email. Try again in a few minutes.',
    when: 'The email provider refused or could not be reached.',
  },
  rateLimited: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: 'RATE_LIMITED',
    message: 'Too many requests. Try again shortly.',
    when: 'Too many requests from this address.',
  },
} satisfies Record<string, DocumentedError>;
