import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import { PARTNERS_ERROR_CODES as CODES } from './partners.constants';

export interface AllowanceView {
  /** From the candidate's plan; null: unlimited. */
  readonly limit: number | null;
  readonly used: number;
  readonly resetsAt: string;
}

export const emailNotVerified = (): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.emailNotVerified,
    message: 'Verify your email to connect with partners.',
  });

export const limitReached = (allowance: AllowanceView): ApiException =>
  new ApiException({
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.limitReached,
    message: 'You’ve reached this week’s request limit.',
    meta: { ...allowance },
  });

export const alreadyConnected = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyConnected,
    message: 'You’re already partners.',
  });

export const alreadyRequested = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyRequested,
    message: 'There’s already a request between you waiting for a reply.',
  });

export const requestCooldown = (availableAt: Date): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.cooldown,
    message: 'You can ask this person again later.',
    meta: { availableAt: availableAt.toISOString() },
  });

export const partnerNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: CODES.partnerNotFound,
    message: 'We couldn’t find this person.',
  });

export const requestNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: CODES.requestNotFound,
    message: 'We couldn’t find this request.',
  });

export const requestNotPending = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.requestNotPending,
    message: 'This request has already been answered or has expired.',
  });

export const invalidField = (field: string, issue: string, message: string): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: COMMON_ERROR_CODES.validationFailed,
    message,
    details: [{ field, issue }],
  });
