import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../../common/exceptions/api.exception';
import { ADMIN_SUPPORT_ERROR_CODES as CODES } from './admin-support.constants';

export const ticketNotFound = (message = 'We couldn’t find this ticket.'): ApiException =>
  new ApiException({ status: HttpStatus.NOT_FOUND, code: COMMON_ERROR_CODES.notFound, message });

export const screenshotNotFound = (): ApiException =>
  ticketNotFound('This message has no screenshot.');

export const invalidAssignee = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.invalidAssignee,
    message: 'Choose an active administrator who can answer support tickets.',
  });

export const nothingToChange = (): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: COMMON_ERROR_CODES.validationFailed,
    message: 'Send a status, priority or category to change.',
    details: [{ field: 'status', issue: 'isRequired' }],
  });
