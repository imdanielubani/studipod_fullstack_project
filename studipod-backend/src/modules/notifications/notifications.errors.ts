import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import { NOTIFICATIONS_ERROR_CODES as CODES } from './notifications.constants';

export const pushUnavailable = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.pushUnavailable,
    message: 'Push notifications aren’t available yet.',
  });

export const unknownField = (field: string, placeholder: string): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.unknownField,
    message: `“${placeholder}” isn’t a field you can use here.`,
    meta: { field, placeholder },
  });

export const tooLong = (field: string, max: number): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.tooLong,
    message: `Keep the ${field} to ${max} characters or fewer.`,
    meta: { field, max },
  });

export const alwaysOn = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.alwaysOn,
    message: 'This message keeps people safe, so it can’t be turned off.',
  });

export const testEmailOnly = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.testEmailOnly,
    message: 'Tests can only be sent for emails.',
  });

export const notResendable = (message = 'This message can’t be sent again.'): ApiException =>
  new ApiException({ status: HttpStatus.CONFLICT, code: CODES.notResendable, message });

export const reminderOrder = (field = 'secondBefore'): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.reminderOrder,
    message: 'The second reminder must come after the first one.',
    meta: { field },
  });

export const notificationNotFound = (what = 'message'): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: `We couldn’t find this ${what}.`,
  });

export const invalidField = (field: string, issue: string, message: string): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: COMMON_ERROR_CODES.validationFailed,
    message,
    details: [{ field, issue }],
  });
