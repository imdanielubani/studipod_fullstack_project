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
