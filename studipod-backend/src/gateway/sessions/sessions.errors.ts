import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import { SESSIONS_ERROR_CODES as CODES } from '../../modules/bookings/bookings.constants';
import type { WeeklyUsage } from '../../modules/bookings/session-rules';

export const sessionNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: CODES.notFound,
    message: 'We couldn’t find this session.',
  });

export const invalidState = (
  message = 'This session can’t be changed that way now.',
): ApiException =>
  new ApiException({ status: HttpStatus.CONFLICT, code: CODES.invalidState, message });

export const notAllowed = (message = 'You can’t do this for this session.'): ApiException =>
  new ApiException({ status: HttpStatus.FORBIDDEN, code: CODES.notAllowed, message });

export const weeklyLimit = (usage: WeeklyUsage): ApiException =>
  new ApiException({
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.weeklyLimit,
    message: 'You’ve reached this week’s session limit.',
    meta: { ...usage },
  });

export const restricted = (until: Date): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.restricted,
    message: 'You can’t book new sessions for now.',
    meta: { until: until.toISOString() },
  });

export const tooEarly = (opensAt: Date): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.tooEarly,
    message: 'You can mark a no-show a little after the start.',
    meta: { opensAt: opensAt.toISOString() },
  });

export const roomClosed = (opensAt: Date): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.roomClosed,
    message: 'The room isn’t open for this session now.',
    meta: { opensAt: opensAt.toISOString() },
  });

export const alreadyDisputed = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyDisputed,
    message: 'You’ve already disputed this no-show.',
  });

export const invalidField = (field: string, issue: string, message: string): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: COMMON_ERROR_CODES.validationFailed,
    message,
    details: [{ field, issue }],
  });
