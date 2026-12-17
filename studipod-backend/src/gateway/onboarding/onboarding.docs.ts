import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';

// Errors of the onboarding and catalogue endpoints, for the OpenAPI document.

export const ONBOARDING_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'A field is missing, malformed or not allowed (`details[]` per field), or no photo file was sent.',
  },
  unauthenticated: {
    status: HttpStatus.UNAUTHORIZED,
    code: 'UNAUTHENTICATED',
    message: 'Your session has ended. Log in again.',
    when: 'No valid candidate access token.',
  },
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'Not found.',
    when: 'Unknown step or country code.',
  },
  invalidAnswer: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: 'ONBOARDING_INVALID_ANSWER',
    message: 'This answer can’t be saved. Check it and try again.',
    when: 'Well formed but not valid: an ID not in the catalogue, a region of another country, a time zone outside the region, an onboarding exam (the first) outside the candidate’s countries, a time outside its part of the day, or skipping a required step. `details[0]` names the field and issue.',
  },
  incomplete: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: 'ONBOARDING_INCOMPLETE',
    message: 'Answer the required steps before finishing.',
    when: 'Finish, or save or skip a later step, before Where you are and Your exam are answered (steps are in order: welcome, location, profession, exam, exam-days, subjects, study-style, visibility). `meta.missingSteps` lists the ones missing; the message is “Answer the required steps first.” for a step.',
    meta: { missingSteps: ['exam'] },
  },
  photoTooLarge: {
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    code: 'PHOTO_TOO_LARGE',
    message: 'That photo is too large. Choose one of 5 MB or less.',
    when: 'Over 5 MB.',
    meta: { maxBytes: 5242880 },
  },
  photoUnsupported: {
    status: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
    code: 'PHOTO_UNSUPPORTED_TYPE',
    message: 'Choose a JPG or PNG photo.',
    when: 'Not a JPG, PNG or WebP image (checked from the contents, not the name).',
  },
  photoTooSmall: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: 'PHOTO_TOO_SMALL',
    message: 'Choose a photo at least 128 × 128 pixels.',
    when: 'Shorter side under 128 pixels.',
    meta: { minDimension: 128 },
  },
  storageUnavailable: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: 'SERVICE_UNAVAILABLE',
    message: 'Photo uploads are not available right now.',
    when: 'File storage is not configured on this server.',
  },
  requestLimit: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: 'CATALOGUE_REQUEST_LIMIT',
    message: 'You have 20 requests waiting. We’ll email you as we deal with them.',
    when: 'The candidate already has 20 requests waiting for review. `meta.limit` gives the number.',
    meta: { limit: 20 },
  },
  rateLimited: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: 'RATE_LIMITED',
    message: 'Too many requests. Try again shortly.',
    when: 'Too many requests from this client.',
  },
} as const satisfies Record<string, DocumentedError>;
