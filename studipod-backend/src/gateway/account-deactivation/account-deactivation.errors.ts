import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';

export const ACCOUNT_DEACTIVATION_ERROR_CODES = {
  alreadyRequested: 'DEACTIVATION_ALREADY_REQUESTED',
} as const;

export const deactivationAlreadyRequested = (answerBy: Date): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: ACCOUNT_DEACTIVATION_ERROR_CODES.alreadyRequested,
    message: 'You already asked to delete your account. We’ll answer soon.',
    meta: { answerBy: answerBy.toISOString() },
  });

export const noDeactivationRequest = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: COMMON_ERROR_CODES.notFound,
    message: 'There’s no request to cancel.',
  });
