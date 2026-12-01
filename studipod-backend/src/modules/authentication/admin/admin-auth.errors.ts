import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../../common/exceptions/api.exception';
import {
  ADMIN_AUTH_ERROR_CODES as CODES,
  type AccessDeniedReason,
  type PasswordPolicyRule,
} from './admin-auth.constants';

// One factory per error in the admin authentication contract, so status,
// code and copy stay consistent everywhere they are thrown.

export const invalidCredentials = (attemptsRemaining: number): ApiException =>
  new ApiException({
    status: HttpStatus.UNAUTHORIZED,
    code: CODES.invalidCredentials,
    message: 'Incorrect email or password.',
    meta: { attemptsRemaining },
  });

export const accountLocked = (lockedUntil: Date): ApiException =>
  new ApiException({
    status: HttpStatus.LOCKED,
    code: CODES.accountLocked,
    message: 'Too many failed attempts. This account is temporarily locked.',
    meta: { lockedUntil: lockedUntil.toISOString() },
  });

export const accessDenied = (details: {
  reason: AccessDeniedReason;
  email: string;
  attemptedAt: Date;
  accessRequestToken: string | null;
}): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.accessDenied,
    message: 'This account cannot use the admin console.',
    meta: {
      reason: details.reason,
      email: details.email,
      attemptedAt: details.attemptedAt.toISOString(),
      accessRequestToken: details.accessRequestToken,
    },
  });

export const codeIncorrect = (attemptsRemaining: number): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.codeIncorrect,
    message: 'That code is not right.',
    meta: { attemptsRemaining },
  });

export const codeExpired = (): ApiException =>
  new ApiException({
    status: HttpStatus.GONE,
    code: CODES.codeExpired,
    message: 'This code has expired. Request a new one.',
  });

export const challengeExpired = (): ApiException =>
  new ApiException({
    status: HttpStatus.GONE,
    code: CODES.challengeExpired,
    message: 'Sign in again to get a new code.',
  });

export const resendTooSoon = (resendAvailableAt: Date): ApiException =>
  new ApiException({
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.resendTooSoon,
    message: 'Wait a moment before requesting another code.',
    meta: { resendAvailableAt: resendAvailableAt.toISOString() },
  });

export const tooManyRequests = (): ApiException =>
  new ApiException({
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.rateLimited,
    message: 'Too many requests. Try again shortly.',
  });

export const resetLinkInvalid = (): ApiException =>
  new ApiException({
    status: HttpStatus.GONE,
    code: CODES.resetLinkInvalid,
    message: 'This link has expired or has already been used.',
  });

export const passwordPolicyViolation = (rule: PasswordPolicyRule): ApiException =>
  new ApiException({
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: CODES.passwordPolicy,
    message: 'Choose a different password.',
    meta: { rule },
  });

export const accessRequestInvalid = (): ApiException =>
  new ApiException({
    status: HttpStatus.GONE,
    code: CODES.accessRequestInvalid,
    message: 'Sign in again to request access.',
  });

export const unauthenticated = (): ApiException =>
  new ApiException({
    status: HttpStatus.UNAUTHORIZED,
    code: CODES.unauthenticated,
    message: 'Your session has ended. Sign in again.',
  });
