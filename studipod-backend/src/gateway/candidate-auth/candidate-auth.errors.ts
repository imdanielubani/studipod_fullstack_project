import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import { UserStatus } from '../../database/prisma/generated/client';
import { CANDIDATE_AUTH_ERROR_CODES as CODES } from './candidate-auth.constants';
import type { SignInRefusal } from '../../integrations/sign-in-identity';

// One factory per error of the candidate authentication API, so status, code and
// copy stay consistent. Codes match the webapp (src/features/authentication/api/contract.ts).

/** No valid candidate session: the webapp shows Log in. */
export const candidateUnauthenticated = (): ApiException =>
  new ApiException({
    status: HttpStatus.UNAUTHORIZED,
    code: COMMON_ERROR_CODES.unauthenticated,
    message: 'Your session has ended. Log in again.',
  });

export const emailAlreadyRegistered = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.emailAlreadyRegistered,
    message: 'This email already has an account.',
  });

export const invalidCredentials = (attemptsRemaining: number): ApiException =>
  new ApiException({
    status: HttpStatus.UNAUTHORIZED,
    code: CODES.invalidCredentials,
    message: 'Email or password is incorrect.',
    meta: { attemptsRemaining },
  });

export const accountLocked = (lockedUntil: Date): ApiException =>
  new ApiException({
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.accountLocked,
    message: 'Too many wrong passwords. Logging in is paused for a while.',
    meta: { lockedUntil: lockedUntil.toISOString() },
  });

export const accountSuspended = (): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.accountSuspended,
    message: 'This account is suspended. Contact StudiPod support.',
  });

export const accountBlocked = (): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.accountBlocked,
    message: 'This account is blocked. Contact StudiPod support.',
  });

/** The account can't be used: blocked, or suspended (closed accounts past reopening count as suspended). */
export const accountUnavailable = (status: UserStatus): ApiException =>
  status === UserStatus.BLOCKED ? accountBlocked() : accountSuspended();

export const codeIncorrect = (
  attemptsRemaining: number,
  reason: 'INCORRECT' | 'EXPIRED' = 'INCORRECT',
): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.codeIncorrect,
    message:
      reason === 'EXPIRED' ? 'This code has expired. Send a new one.' : 'That code isn’t right.',
    meta: { attemptsRemaining, reason },
  });

export const codeAttemptsExceeded = (retryAt: Date): ApiException =>
  new ApiException({
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.codeAttemptsExceeded,
    message: 'Too many wrong codes. Wait 10 minutes, then try again.',
    meta: { retryAt: retryAt.toISOString() },
  });

export const resendTooSoon = (resendAvailableAt: Date): ApiException =>
  new ApiException({
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.resendTooSoon,
    message: 'Wait a moment before sending another code.',
    meta: { resendAvailableAt: resendAvailableAt.toISOString() },
  });

export const emailAlreadyVerified = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.emailAlreadyVerified,
    message: 'This email is already verified.',
  });

export const resetLinkInvalid = (): ApiException =>
  new ApiException({
    status: HttpStatus.GONE,
    code: CODES.resetLinkInvalid,
    message: 'This link has expired or was already used. Ask for a new one.',
  });

export const passwordIncorrect = (): ApiException =>
  new ApiException({
    status: HttpStatus.FORBIDDEN,
    code: CODES.passwordIncorrect,
    message: 'Password is incorrect.',
  });

export const ssoEmailHasPassword = (email: string): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.ssoEmailHasPassword,
    message: 'This email already has a password. Log in with your email and password.',
    meta: { email },
  });

export type SsoFailureReason = SignInRefusal | 'EMAIL_NOT_VERIFIED';

export const ssoFailed = (reason: SsoFailureReason): ApiException =>
  new ApiException({
    status: HttpStatus.UNAUTHORIZED,
    code: CODES.ssoFailed,
    message: 'We couldn’t confirm that sign-in. Try again.',
    meta: { reason },
  });

export const ssoUnavailable = (): ApiException =>
  new ApiException({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: CODES.ssoUnavailable,
    message: 'Google and Apple sign-in aren’t available right now.',
  });
