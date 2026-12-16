import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../../common/swagger/api-docs';
import { NOTIFICATIONS_ERROR_CODES as CODES } from '../../notifications/notifications.constants';
import { ADMIN_EMAILS_DOC_ERRORS } from '../emails/admin-emails.docs';
import { ADMIN_USERS_DOC_ERRORS } from '../users/admin-users.docs';
import { QUEUE_UNAVAILABLE } from './admin-notifications.errors';

// Errors of the admin Notifications endpoints, for the OpenAPI document.

export const ADMIN_NOTIFICATIONS_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'A missing or short reason, an unknown channel or status, a page size over 100, or a reminder setting that isn’t allowed. `details[]` names the field.',
  },
  unknownField: {
    status: HttpStatus.BAD_REQUEST,
    code: CODES.unknownField,
    message: '“{seat number}” isn’t a field you can use here.',
    when: 'The title or body uses a field this message doesn’t have. `meta.field` is title or body.',
    meta: { field: 'body', placeholder: 'seatNumber' },
  },
  tooLong: {
    status: HttpStatus.BAD_REQUEST,
    code: CODES.tooLong,
    message: 'Keep the title to 50 characters or fewer.',
    when: 'Longer than the channel allows. `meta.field` and `meta.max` say which and how long.',
    meta: { field: 'title', max: 50 },
  },
  reminderOrder: {
    status: HttpStatus.BAD_REQUEST,
    code: CODES.reminderOrder,
    message: 'The second reminder must come after the first one.',
    when: '`secondBefore` is not closer to the session than `firstBefore`.',
    meta: { field: 'secondBefore' },
  },
  unauthenticated: ADMIN_EMAILS_DOC_ERRORS.unauthenticated,
  forbidden: {
    status: HttpStatus.FORBIDDEN,
    code: 'FORBIDDEN',
    message: 'You do not have permission to do this.',
    when: 'Missing notifications.view (reading) or notifications.manage (changes, tests and sending again). `meta.required` lists them.',
    meta: { required: ['notifications.manage'] },
  },
  notFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'We couldn’t find this message.',
    when: 'Unknown channel, key, delivery or rule, or an email asked for on a push or in-app route.',
  },
  alwaysOn: {
    status: HttpStatus.CONFLICT,
    code: CODES.alwaysOn,
    message: 'This message keeps people safe, so it can’t be turned off.',
    when: 'Safety notices, and emails people need for their account such as codes and links.',
  },
  testEmailOnly: {
    status: HttpStatus.CONFLICT,
    code: CODES.testEmailOnly,
    message: 'Tests can only be sent for emails.',
    when: 'A test for a push or in-app message.',
  },
  notResendable: {
    status: HttpStatus.CONFLICT,
    code: CODES.notResendable,
    message: 'This message can’t be sent again.',
    when: 'It didn’t fail, its content isn’t kept (for example verification codes), the address doesn’t work, or it is in-app.',
  },
  testNotSent: ADMIN_EMAILS_DOC_ERRORS.testNotSent,
  queueUnavailable: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: QUEUE_UNAVAILABLE,
    message: 'We couldn’t start sending. Try again in a few minutes.',
    when: 'The job queue (Valkey) is unavailable.',
  },
  announcementTooSoon: {
    status: HttpStatus.CONFLICT,
    code: CODES.announcementTooSoon,
    message: 'An announcement was sent a few minutes ago. You can send another one soon.',
    when: 'Another announcement was confirmed less than 10 minutes ago (by anyone). `meta.availableAt` says when.',
    meta: { availableAt: '2026-12-16T10:10:00.000Z' },
  },
  announcementForbidden: {
    status: HttpStatus.FORBIDDEN,
    code: 'FORBIDDEN',
    message: 'You do not have permission to do this.',
    when: 'Missing notifications.view or notifications.announce.',
    meta: { required: ['notifications.announce'] },
  },
  codeIncorrect: ADMIN_USERS_DOC_ERRORS.codeIncorrect,
  codeExpired: ADMIN_USERS_DOC_ERRORS.codeExpired,
  challengeExpired: ADMIN_USERS_DOC_ERRORS.challengeExpired,
  resendTooSoon: ADMIN_USERS_DOC_ERRORS.resendTooSoon,
  accountLocked: ADMIN_USERS_DOC_ERRORS.locked,
  rateLimited: ADMIN_EMAILS_DOC_ERRORS.rateLimited,
} as const satisfies Record<string, DocumentedError>;
