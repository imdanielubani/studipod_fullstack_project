import { HttpStatus } from '@nestjs/common';
import { ApiException, COMMON_ERROR_CODES } from '../../common/exceptions/api.exception';
import { ACCOUNT_ERROR_CODES as CODES } from './account.constants';

// One factory per error of the account settings endpoints. Codes match the webapp
// (src/features/settings/api/account-contract.ts).

export const emailUnchanged = (): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.emailUnchanged,
    message: 'That’s already your email.',
  });

export const emailChangeNeedsPassword = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.emailChangeNeedsPassword,
    message:
      'You log in with Google or Apple. Set a password first, then you can change your email.',
  });

export const noEmailChange = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: CODES.noEmailChange,
    message: 'There’s no email change waiting.',
  });

export const emailChangeResendTooSoon = (resendAvailableAt: Date): ApiException =>
  new ApiException({
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: 'RESEND_TOO_SOON',
    message: 'Wait a moment before sending another link.',
    meta: { resendAvailableAt: resendAvailableAt.toISOString() },
  });

export const emailChangeLinkInvalid = (): ApiException =>
  new ApiException({
    status: HttpStatus.GONE,
    code: CODES.emailChangeLinkInvalid,
    message: 'This link has expired or was already used. Ask for a new one in Settings.',
  });

export const mobileInvalid = (): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.mobileInvalid,
    message: 'Enter a mobile number with its country code, for example +44 7700 900123.',
    details: [{ field: 'mobile', issue: 'mobileInvalid' }],
  });

export const noPassword = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.noPassword,
    message: 'This account has no password. You log in with Google or Apple.',
  });

export const passwordReused = (): ApiException =>
  new ApiException({
    status: HttpStatus.BAD_REQUEST,
    code: CODES.passwordReused,
    message: 'Choose a password you aren’t using now.',
    details: [{ field: 'newPassword', issue: 'passwordReused' }],
  });

export const currentSession = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.currentSession,
    message: 'This is the device you’re using. Log out instead.',
  });

export const sessionNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: COMMON_ERROR_CODES.notFound,
    message: 'That device isn’t logged in any more.',
  });

export const identityInUse = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.identityInUse,
    message: 'That account is already connected to another StudiPod account.',
  });

export const providerAlreadyLinked = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.providerAlreadyLinked,
    message: 'Another account from this provider is already connected. Disconnect it first.',
  });

export const otherProviderLinked = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.otherProviderLinked,
    message:
      'You already log in with another account. Only one of Google or Apple can be connected.',
  });

export const identityNotFound = (): ApiException =>
  new ApiException({
    status: HttpStatus.NOT_FOUND,
    code: COMMON_ERROR_CODES.notFound,
    message: 'That account isn’t connected.',
  });

export const lastSignInMethod = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.lastSignInMethod,
    message: 'This is your only way to log in. Set a password or connect another account first.',
  });

export const dataExportTooSoon = (nextRequestAt: Date): ApiException =>
  new ApiException({
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.dataExportTooSoon,
    message: 'You can ask for your data once a day.',
    meta: { nextRequestAt: nextRequestAt.toISOString() },
  });

export const dataExportUnavailable = (): ApiException =>
  new ApiException({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: CODES.dataExportUnavailable,
    message: 'Downloading your data isn’t available right now. Try again later.',
  });
