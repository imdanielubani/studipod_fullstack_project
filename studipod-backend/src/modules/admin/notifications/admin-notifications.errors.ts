import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../../common/exceptions/api.exception';
import { NOTIFICATIONS_ERROR_CODES as CODES } from '../../notifications/notifications.constants';

export const QUEUE_UNAVAILABLE = 'notifications.queue_unavailable';

/** Sending again needs the job queue (Valkey); it couldn't take the job. */
export const queueUnavailable = (): ApiException =>
  new ApiException({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: QUEUE_UNAVAILABLE,
    message: 'We couldn’t start sending. Try again in a few minutes.',
  });

/** One announcement every 10 minutes, across all administrators. */
export const announcementTooSoon = (availableAt: Date): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.announcementTooSoon,
    message: 'An announcement was sent a few minutes ago. You can send another one soon.',
    meta: { availableAt: availableAt.toISOString() },
  });

/** A scheduled time clashes with another announcement (10 minutes either side). */
export const announcementTimeTaken = (availableAt: Date): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.announcementTimeTaken,
    message: 'Another announcement goes out within 10 minutes of that time. Choose another time.',
    meta: { availableAt: availableAt.toISOString() },
  });

/** Scheduled times are at least 10 minutes and at most 30 days ahead. */
export const scheduleOutOfRange = (earliest: Date, latest: Date): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.scheduleOutOfRange,
    message: 'Choose a time at least 10 minutes and at most 30 days from now.',
    meta: { field: 'scheduledAt', earliest: earliest.toISOString(), latest: latest.toISOString() },
  });

/** A country or exam that isn't in the catalogue. */
export const unknownAudience = (field: 'countries' | 'exams', value: string): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.unknownAudience,
    message:
      field === 'countries'
        ? 'One of the countries isn’t in the catalogue.'
        : 'One of the exams isn’t in the catalogue.',
    meta: { field, value },
  });

/** Only scheduled announcements that haven't started can be cancelled. */
export const notCancellable = (status: string): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.notCancellable,
    message: 'This announcement can’t be cancelled: it has already started or was cancelled.',
    meta: { status },
  });

export const announcementNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'We couldn’t find this announcement.',
  });
