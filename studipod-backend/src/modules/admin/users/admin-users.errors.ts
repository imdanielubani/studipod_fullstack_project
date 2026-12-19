import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../../common/exceptions/api.exception';

export const ADMIN_USERS_ERROR_CODES = {
  actionNotAllowed: 'USER_ACTION_NOT_ALLOWED',
  deactivationBlocked: 'DEACTIVATION_BLOCKED',
  noDeactivationRequest: 'NO_DEACTIVATION_REQUEST',
  codeIncorrect: 'CODE_INCORRECT',
  codeExpired: 'CODE_EXPIRED',
  challengeExpired: 'CHALLENGE_EXPIRED',
  resendTooSoon: 'RESEND_TOO_SOON',
  twoStepNotOn: 'TWO_STEP_NOT_ON',
} as const;
const CODES = ADMIN_USERS_ERROR_CODES;

export const userNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: COMMON_ERROR_CODES.notFound,
    message: 'We couldn’t find this user.',
  });

/** The account's status doesn't allow this change (for example blocking a blocked account). */
export const actionNotAllowed = (status: string): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.actionNotAllowed,
    message: 'This account changed. Refresh the page and try again.',
    meta: { status },
  });

/** Reset two-step: the candidate doesn't have it on (any more). */
export const twoStepNotOn = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.twoStepNotOn,
    message: 'Two-step verification is already off for this account.',
  });

export const noDeactivationRequest = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.noDeactivationRequest,
    message: 'This request was already answered or cancelled.',
  });

/** Something on the account is still open, so it can't be closed yet. */
export const deactivationBlocked = (openTickets: readonly string[]): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.deactivationBlocked,
    message:
      openTickets.length === 1
        ? '1 support ticket is still open.'
        : `${openTickets.length} support tickets are still open.`,
    meta: { openTickets: [...openTickets] },
  });

export const codeIncorrect = (attemptsRemaining: number): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.codeIncorrect,
    message: 'That code is incorrect.',
    meta: { attemptsRemaining },
  });

export const codeExpired = (): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.codeExpired,
    message: 'That code has expired. Send a new one.',
  });

/** Used, replaced by a newer one, out of tries or too old: start again. */
export const challengeExpired = (): ApiException =>
  new ApiException({
    status: HttpStatus.GONE,
    code: CODES.challengeExpired,
    message: 'This confirmation has expired. Start again.',
  });

export const resendTooSoon = (resendAvailableAt: Date): ApiException =>
  new ApiException({
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.resendTooSoon,
    message: 'Wait a moment before asking for another code.',
    meta: { resendAvailableAt: resendAvailableAt.toISOString() },
  });
