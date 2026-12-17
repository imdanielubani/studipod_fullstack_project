import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../../common/exceptions/api.exception';
import { FEED_ERROR_CODES as CODES } from './admin-feed.constants';

export const feedItemNotFound = (message = 'We couldn’t find this item.'): ApiException =>
  new ApiException({ status: HttpStatus.NOT_FOUND, code: CODES.notFound, message });

export const feedInvalidState = (message: string): ApiException =>
  new ApiException({ status: HttpStatus.CONFLICT, code: CODES.invalidState, message });

export const feedAlreadyDecided = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyDecided,
    message: 'Nothing is waiting for a decision on this item.',
  });

export const feedInvalidField = (field: string, issue: string, message: string): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: COMMON_ERROR_CODES.validationFailed,
    message,
    details: [{ field, issue }],
  });

export const feedNotAllowed = (): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.notAllowed,
    message: 'You no longer have permission to do this.',
  });
