import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../../common/exceptions/api.exception';

export const QUEUE_UNAVAILABLE = 'notifications.queue_unavailable';

/** Sending again needs the job queue (Valkey); it couldn't take the job. */
export const queueUnavailable = (): ApiException =>
  new ApiException({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: QUEUE_UNAVAILABLE,
    message: 'We couldn’t start sending. Try again in a few minutes.',
  });
