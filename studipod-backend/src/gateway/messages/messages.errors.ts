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

export const requestLimited = (retryAt: Date): ApiException =>
  new ApiException({
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.requestLimited,
    message: 'You’ve sent 10 message requests today. Try again later.',
    meta: { retryAt: retryAt.toISOString(), limit: 10 },
  });

export const noRequest = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.noRequest,
    message: 'There’s no message request to answer here.',
  });

export const fileMissing = (): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: COMMON_ERROR_CODES.validationFailed,
    message: 'Send one file in the "file" field of a multipart/form-data request.',
    details: [{ field: 'file', issue: 'isRequired' }],
  });

export const fileTooLarge = (maxBytes: number): ApiException =>
  new ApiException({
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    code: CODES.fileTooLarge,
    message: 'That file is too large. Choose one of 50 MB or less.',
    meta: { maxBytes },
  });

export const fileUnsupported = (): ApiException =>
  new ApiException({
    status: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
    code: CODES.fileUnsupported,
    message: 'Send a JPG, PNG or WebP photo, or a PDF.',
  });

export const fileNotAllowed = (): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.fileNotAllowed,
    message: 'Files can be sent once they accept your message request.',
  });

export const filesUnavailable = (): ApiException =>
  new ApiException({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: CODES.filesUnavailable,
    message: 'Sending files isn’t available right now.',
  });
