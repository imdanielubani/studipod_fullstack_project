import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../../../common/exceptions/api.exception';
import { ADMIN_AUTH_ERROR_CODES } from '../admin-auth.constants';
import { ADMIN_ACCOUNT_ERROR_CODES } from './admin-account.constants';

export const sessionNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: COMMON_ERROR_CODES.notFound,
    message: 'This session was not found.',
  });

export const signInEventNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: COMMON_ERROR_CODES.notFound,
    message: 'This sign-in attempt was not found.',
  });

export const cannotSignOutCurrentSession = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: ADMIN_ACCOUNT_ERROR_CODES.currentSession,
    message: 'This is the session you are using. Use Sign out instead.',
  });

/**
 * Wrong current password when changing it. 400, not 401: the session is still
 * valid, and a 401 would make the dashboard sign the administrator out.
 */
export const currentPasswordIncorrect = (attemptsRemaining: number): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: ADMIN_AUTH_ERROR_CODES.invalidCredentials,
    message: 'Your current password is not right.',
    meta: { attemptsRemaining },
  });
