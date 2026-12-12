import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../common/exceptions/api.exception';
import { MODERATION_ERROR_CODES as CODES } from '../../modules/moderation/moderation.constants';

export const noticeNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'We couldn’t find this decision.',
  });

export const appealClosed = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.appealClosed,
    message: 'This decision can no longer be appealed.',
  });

export const alreadyAppealed = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyAppealed,
    message: 'You’ve already appealed this decision.',
  });

export const invalidToken = (): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.invalidToken,
    message: 'This appeal link isn’t valid any more.',
  });
