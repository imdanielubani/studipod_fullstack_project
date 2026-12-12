import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import { MESSAGES_ERROR_CODES as CODES } from '../../modules/messaging/messaging.constants';

export const conversationNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'We couldn’t find this conversation.',
  });

export const messageNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'We couldn’t find this message.',
  });

export const notAllowed = (message = 'You can’t message this person.'): ApiException =>
  new ApiException({ status: HttpStatus.FORBIDDEN, code: CODES.notAllowed, message });

export const notEditable = (message: string): ApiException =>
  new ApiException({ status: HttpStatus.FORBIDDEN, code: CODES.notEditable, message });

export const restricted = (until: Date): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.restricted,
    message: 'You can’t send messages for now.',
    meta: { until: until.toISOString() },
  });

export const sendRateLimited = (retryAt: Date): ApiException =>
  new ApiException({
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.rateLimited,
    message: 'You’re sending messages too quickly. Wait a moment and try again.',
    meta: { retryAt: retryAt.toISOString() },
  });

export const invalidField = (field: string, issue: string, message: string): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: COMMON_ERROR_CODES.validationFailed,
    message,
    details: [{ field, issue }],
  });
