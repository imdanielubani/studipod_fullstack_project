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
  announcementTimeTaken: {
    status: HttpStatus.CONFLICT,
    code: CODES.announcementTimeTaken,
    message: 'Another announcement goes out within 10 minutes of that time. Choose another time.',
    when: 'Another announcement sends (or is scheduled) less than 10 minutes before or after the chosen time. `meta.availableAt` is the next free time after it.',
    meta: { availableAt: '2026-12-18T09:40:00.000Z' },
  },
  scheduleOutOfRange: {
    status: HttpStatus.BAD_REQUEST,
    code: CODES.scheduleOutOfRange,
    message: 'Choose a time at least 10 minutes and at most 30 days from now.',
    when: '`scheduledAt` is less than 10 minutes or more than 30 days ahead (checked when the code is sent and again when it is confirmed).',
    meta: {
      field: 'scheduledAt',
      earliest: '2026-12-16T10:10:00.000Z',
      latest: '2027-01-15T10:00:00.000Z',
    },
  },
  unknownAudience: {
    status: HttpStatus.BAD_REQUEST,
    code: CODES.unknownAudience,
    message: 'One of the exams isn’t in the catalogue.',
    when: 'A country or exam that isn’t in the live catalogue. `meta.field` and `meta.value` say which.',
    meta: { field: 'exams', value: 'exam-id' },
  },
  notCancellable: {
    status: HttpStatus.CONFLICT,
    code: CODES.notCancellable,
    message: 'This announcement can’t be cancelled: it has already started or was cancelled.',
    when: 'It isn’t scheduled any more. `meta.status` is its status now.',
    meta: { status: 'sending' },
  },
  announcementNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'We couldn’t find this announcement.',
    when: 'No confirmed announcement has this id.',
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
