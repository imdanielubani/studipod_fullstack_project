import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../common/exceptions/api.exception';
import { CANDIDATE_AUTH_ERROR_CODES } from '../candidate-auth/candidate-auth.constants';
import { TWO_STEP_ERROR_CODES as CODES } from './two-step.constants';

// One factory per two-step error, so status, code and copy stay consistent with the webapp
// (src/features/settings/api/account/contract.ts and the log-in code step).

export const twoStepAlreadyOn = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.alreadyOn,
    message: 'Two-step verification is already on. Turn it off first to set it up again.',
  });

export const twoStepNotOn = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.notOn,
    message: 'Two-step verification is off for this account.',
  });

export const twoStepSetupExpired = (): ApiException =>
  new ApiException({
    status: HttpStatus.GONE,
    code: CODES.setupExpired,
    message: 'This set-up has expired. Start again to get a new key.',
  });

export const twoStepCodeIncorrect = (attemptsRemaining: number): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.codeIncorrect,
    message: 'That code isn’t right.',
    meta: { attemptsRemaining },
  });

export const twoStepChallengeInvalid = (): ApiException =>
  new ApiException({
    status: HttpStatus.UNAUTHORIZED,
    code: CODES.challengeInvalid,
    message: 'This log-in has expired. Log in again.',
  });

export const twoStepConfirmationRequired = (needs: 'code' | 'code-or-password'): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.confirmationRequired,
    message:
      needs === 'code'
        ? 'Enter a code from your authenticator app or a recovery code.'
        : 'Enter a code from your authenticator app or your password.',
    meta: { needs },
  });

/** 5 wrong codes: the same ACCOUNT_LOCKED as wrong passwords, so the webapp shows one pause. */
export const codesLocked = (lockedUntil: Date): ApiException =>
  new ApiException({
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CANDIDATE_AUTH_ERROR_CODES.accountLocked,
    message: 'Too many wrong codes. Code checks are paused for a while.',
    meta: { lockedUntil: lockedUntil.toISOString() },
  });
