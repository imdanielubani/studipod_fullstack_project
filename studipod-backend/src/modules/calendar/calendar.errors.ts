import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../common/exceptions/api.exception';
import { CALENDAR_ERROR_CODES as CODES } from './calendar.constants';

// One factory per calendar error, so status, code and copy stay the same as the webapp's.

export const calendarUnavailable = (): ApiException =>
  new ApiException({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: CODES.unavailable,
    message: 'This calendar can’t be connected yet.',
  });

export const calendarAlreadyConnected = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyConnected,
    message: 'This calendar is already connected. Disconnect it first to use another account.',
  });
