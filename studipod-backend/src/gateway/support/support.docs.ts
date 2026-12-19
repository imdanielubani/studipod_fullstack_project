import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import { SCREENSHOT_RULES } from '../../modules/support/support-tickets';
import { ONBOARDING_DOC_ERRORS } from '../onboarding/onboarding.docs';
import { SUPPORT_ERROR_CODES } from './support.constants';

// Errors of the Support endpoints, for the OpenAPI document.

export const SUPPORT_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'A field is missing, too long or not allowed (`details[]` per field), or no screenshot file was sent.',
  },
  unauthenticated: ONBOARDING_DOC_ERRORS.unauthenticated,
  rateLimited: ONBOARDING_DOC_ERRORS.rateLimited,
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'This ticket doesn’t exist.',
    when: 'No ticket of this candidate has this id, or the message or screenshot isn’t on it.',
  },
  screenshotTooLarge: {
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    code: SUPPORT_ERROR_CODES.screenshotTooLarge,
    message: 'That screenshot is too large. Choose one of 5 MB or less.',
    when: 'The file is larger than 5 MB. `meta.maxBytes` gives the limit.',
    meta: { maxBytes: SCREENSHOT_RULES.maxBytes },
  },
  screenshotUnsupported: {
    status: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
    code: SUPPORT_ERROR_CODES.screenshotUnsupported,
    message: 'Choose a JPG or PNG image.',
    when: 'The file is not a JPG or PNG (read from its contents).',
  },
  screenshotNotAllowed: {
    status: HttpStatus.CONFLICT,
    code: SUPPORT_ERROR_CODES.screenshotNotAllowed,
    message: 'A screenshot can only be added once, just after sending.',
    when: 'The ticket or reply already has a screenshot, was sent more than 15 minutes ago, or the reply isn’t the candidate’s own.',
  },
  ticketLocked: {
    status: HttpStatus.CONFLICT,
    code: SUPPORT_ERROR_CODES.ticketLocked,
    message: 'This ticket was closed more than 7 days ago. Send a new ticket instead.',
    when: 'Replying to a resolved or closed ticket more than 7 days after it was resolved or closed.',
  },
} as const satisfies Record<string, DocumentedError>;
