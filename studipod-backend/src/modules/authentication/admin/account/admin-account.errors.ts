import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../../../common/exceptions/api.exception';
import { ADMIN_AUTH_ERROR_CODES } from '../admin-auth.constants';
import type { ProfilePhotoProblem } from '../../../file-storage/profile-photo';
import { ADMIN_ACCOUNT_ERROR_CODES, PROFILE_PHOTO_FIELD } from './admin-account.constants';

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

export const photoMissing = (): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: COMMON_ERROR_CODES.validationFailed,
    message: 'Send one image file in the "photo" field of a multipart/form-data request.',
    details: [{ field: PROFILE_PHOTO_FIELD, issue: 'isRequired' }],
  });

export const photoTooLarge = (maxBytes: number): ApiException =>
  new ApiException({
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    code: ADMIN_ACCOUNT_ERROR_CODES.photoTooLarge,
    message: 'This photo is too large.',
    meta: { maxBytes },
  });

const PHOTO_PROBLEM_MESSAGES: Record<ProfilePhotoProblem, string> = {
  NOT_AN_IMAGE: 'This file is not an image we can read.',
  UNSUPPORTED_FORMAT: 'Use a JPG, PNG or WebP image.',
  TOO_SMALL: 'This photo is too small.',
};

export const photoInvalid = (reason: ProfilePhotoProblem, minDimension: number): ApiException =>
  new ApiException({
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: ADMIN_ACCOUNT_ERROR_CODES.photoInvalid,
    message: PHOTO_PROBLEM_MESSAGES[reason],
    meta: { reason, ...(reason === 'TOO_SMALL' ? { minDimension } : {}) },
  });

export const photoStorageUnavailable = (): ApiException =>
  new ApiException({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: COMMON_ERROR_CODES.serviceUnavailable,
    message: 'Photo uploads are not available right now.',
  });
