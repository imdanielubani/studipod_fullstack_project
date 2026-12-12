import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import { NOTIFICATIONS_ERROR_CODES as CODES } from '../../modules/notifications/notifications.constants';
import { ONBOARDING_DOC_ERRORS } from '../onboarding/onboarding.docs';

// Errors of the webapp Notifications endpoints, for the OpenAPI document.

export const NOTIFICATIONS_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'A malformed id or cursor, a limit over 50, an unknown group, turning off account notices, quiet hours not in HH:mm or with the same start and end, or a push subscription without its keys. `details[]` names the field.',
  },
  unauthenticated: ONBOARDING_DOC_ERRORS.unauthenticated,
  rateLimited: ONBOARDING_DOC_ERRORS.rateLimited,
  pushUnavailable: {
    status: HttpStatus.CONFLICT,
    code: CODES.pushUnavailable,
    message: 'Push notifications aren’t available yet.',
    when: 'The server has no VAPID keys, so push can’t be turned on (preferences say `push.isAvailable: false`).',
  },
} as const satisfies Record<string, DocumentedError>;
