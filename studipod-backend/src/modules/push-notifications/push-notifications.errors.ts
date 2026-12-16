import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../common/exceptions/api.exception';

export const PUSH_ERROR_CODES = {
  noDevice: 'notifications.push_no_device',
  testFailed: 'notifications.push_test_failed',
} as const;

export const pushNoDevice = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: PUSH_ERROR_CODES.noDevice,
    message: 'Push isn’t turned on in this browser yet.',
  });

export const pushTestFailed = (): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_GATEWAY,
    code: PUSH_ERROR_CODES.testFailed,
    message: 'We couldn’t reach this browser’s push service. Try again in a moment.',
  });
