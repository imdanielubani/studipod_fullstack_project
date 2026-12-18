import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import { NOTIFICATIONS_ERROR_CODES as CODES } from '../../modules/notifications/notifications.constants';
import { PUSH_ERROR_CODES } from '../../modules/push-notifications/push-notifications.errors';
import { ONBOARDING_DOC_ERRORS } from '../onboarding/onboarding.docs';

// Errors of the webapp Notifications endpoints, for the OpenAPI document.

export const NOTIFICATIONS_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'A malformed id, cursor or `upTo` time, a limit over 50, an unknown group, turning off account notices, quiet hours not in HH:mm or with the same start and end, a reminder time the reminder rules don’t send now (`reminderTimes`), an unknown `groupDigest`, or a push subscription without its keys. `details[]` names the field.',
  },
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'We couldn’t find this notification.',
    when: 'The notification isn’t this candidate’s or was already deleted (on another device, by Clear all or after 90 days).',
  },
  unauthenticated: ONBOARDING_DOC_ERRORS.unauthenticated,
  rateLimited: ONBOARDING_DOC_ERRORS.rateLimited,
  pushUnavailable: {
    status: HttpStatus.CONFLICT,
    code: CODES.pushUnavailable,
    message: 'Push notifications aren’t available yet.',
    when: 'The server has no VAPID keys, so push can’t be turned on (preferences say `push.isAvailable: false`).',
  },
  pushNoDevice: {
    status: HttpStatus.NOT_FOUND,
    code: PUSH_ERROR_CODES.noDevice,
    message: 'Push isn’t turned on in this browser yet.',
    when: 'No saved subscription for this endpoint (or, without one, no browser of the account still signed in), or the push service said it no longer exists.',
  },
  pushTestFailed: {
    status: HttpStatus.BAD_GATEWAY,
    code: PUSH_ERROR_CODES.testFailed,
    message: 'We couldn’t reach this browser’s push service. Try again in a moment.',
    when: 'Every push service answered with an error.',
  },
} as const satisfies Record<string, DocumentedError>;
