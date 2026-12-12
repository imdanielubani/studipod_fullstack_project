import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import { MESSAGES_ERROR_CODES as CODES } from '../../modules/messaging/messaging.constants';
import { ONBOARDING_DOC_ERRORS } from '../onboarding/onboarding.docs';

// Errors of the webapp Messages endpoints, for the OpenAPI document.

export const MESSAGES_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'A field is missing or not allowed: empty or too long text, a reply to a message that was removed or deleted, an emoji not offered, a reason not offered for this kind of report, details missing for "other", or a message that isn’t the other person’s in this conversation. `details[]` names the field.',
  },
  unauthenticated: ONBOARDING_DOC_ERRORS.unauthenticated,
  rateLimited: ONBOARDING_DOC_ERRORS.rateLimited,
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'We couldn’t find this conversation.',
    when: 'No conversation (or message) with this id that the candidate is part of.',
  },
  notAllowed: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.notAllowed,
    message: 'You can’t message this person.',
    when: 'They aren’t partners now, one of them blocked the other, or the other account isn’t active.',
  },
  restricted: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.restricted,
    message: 'You can’t send messages for now.',
    when: 'Moderation paused messaging for this candidate. `meta.until` says when it ends.',
    meta: { until: '2026-12-19T10:00:00.000Z' },
  },
  notEditable: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.notEditable,
    message: 'Messages can be edited for 15 minutes after sending.',
    when: 'It isn’t the candidate’s own message (edit, delete for everyone), it was removed or deleted for everyone, or the time to change it has passed (15 minutes to edit, 24 hours to delete for everyone).',
  },
  sendRateLimited: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.rateLimited,
    message: 'You’re sending messages too quickly. Wait a moment and try again.',
    when: 'The candidate sent 30 messages in the last minute. `meta.retryAt` says when the next one is allowed.',
    meta: { retryAt: '2026-12-12T10:01:00.000Z' },
  },
} as const satisfies Record<string, DocumentedError>;
