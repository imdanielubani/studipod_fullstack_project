import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../common/swagger/api-docs';
import { CANDIDATE_AUTH_DOC_ERRORS as AUTH } from '../candidate-auth/candidate-auth.docs';
import { ACCOUNT_ERROR_CODES as CODES } from './account.constants';

// Errors of the account settings endpoints, for the OpenAPI document. Codes and statuses
// mirror account.errors.ts.

export const ACCOUNT_DOC_ERRORS = {
  validation: {
    ...AUTH.validation,
    when: 'A field is missing, malformed or not allowed (`details[]` per field). A weak new password is reported per rule (`details[].field` is `newPassword`).',
  },
  unauthenticated: {
    ...AUTH.unauthenticated,
    when: 'No valid candidate access token (`Authorization: Bearer`): logged out, session ended or account suspended.',
  },
  rateLimited: AUTH.rateLimited,
  forbiddenOrigin: AUTH.forbiddenOrigin,
  passwordIncorrect: {
    ...AUTH.passwordIncorrect,
    when: 'The current password is missing or wrong (counts toward the 5-try pause).',
  },
  accountLocked: AUTH.accountLocked,
  emailAlreadyRegistered: {
    ...AUTH.emailAlreadyRegistered,
    when: 'Another account already uses the new address (checked again when the link is opened).',
  },
  ssoFailed: AUTH.ssoFailed,
  ssoUnavailable: AUTH.ssoUnavailable,
  mobileInvalid: {
    status: HttpStatus.BAD_REQUEST,
    code: CODES.mobileInvalid,
    message: 'Enter a mobile number with its country code, for example +44 7700 900123.',
    when: 'The number can’t be a phone number, or it has no country code and onboarding has no home country.',
  },
  emailUnchanged: {
    status: HttpStatus.BAD_REQUEST,
    code: CODES.emailUnchanged,
    message: 'That’s already your email.',
    when: 'The new address is the current one (case is ignored).',
  },
  emailChangeNeedsPassword: {
    status: HttpStatus.CONFLICT,
    code: CODES.emailChangeNeedsPassword,
    message:
      'You log in with Google or Apple. Set a password first, then you can change your email.',
    when: 'The account has no password. Setting one (the emailed link from `POST /auth/password/forgot`) proves the current address is theirs.',
  },
  noEmailChange: {
    status: HttpStatus.NOT_FOUND,
    code: CODES.noEmailChange,
    message: 'There’s no email change waiting.',
    when: 'Nothing to resend or cancel.',
  },
  resendTooSoon: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: 'RESEND_TOO_SOON',
    message: 'Wait a moment before sending another link.',
    when: 'Less than 60 seconds since the last link, or 5 links already sent (cancel and start again). Try again at `meta.resendAvailableAt`.',
    meta: { resendAvailableAt: '2026-12-15T10:16:00.000Z' },
  },
  emailChangeLinkInvalid: {
    status: HttpStatus.GONE,
    code: CODES.emailChangeLinkInvalid,
    message: 'This link has expired or was already used. Ask for a new one in Settings.',
    when: 'Unknown, used, cancelled, replaced or expired (after 24 hours) link, or the account can’t be used.',
  },
  noPassword: {
    status: HttpStatus.CONFLICT,
    code: CODES.noPassword,
    message: 'This account has no password. You log in with Google or Apple.',
    when: 'Nothing to change. Set a password with the emailed link from `POST /auth/password/forgot`.',
  },
  passwordReused: {
    status: HttpStatus.BAD_REQUEST,
    code: CODES.passwordReused,
    message: 'Choose a password you aren’t using now.',
    when: 'The new password is the current one.',
  },
  currentSession: {
    status: HttpStatus.CONFLICT,
    code: CODES.currentSession,
    message: 'This is the device you’re using. Log out instead.',
    when: 'The session is the one making the request: use `POST /auth/log-out`.',
  },
  sessionNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'That device isn’t logged in any more.',
    when: 'No live session of this account has that id.',
  },
  identityInUse: {
    status: HttpStatus.CONFLICT,
    code: CODES.identityInUse,
    message: 'That account is already connected to another StudiPod account.',
    when: 'The Google or Apple account already logs in to someone else’s StudiPod account.',
  },
  providerAlreadyLinked: {
    status: HttpStatus.CONFLICT,
    code: CODES.providerAlreadyLinked,
    message: 'Another account from this provider is already connected. Disconnect it first.',
    when: 'One Google and one Apple account per StudiPod account.',
  },
  otherProviderLinked: {
    status: HttpStatus.CONFLICT,
    code: CODES.otherProviderLinked,
    message:
      'You already log in with another account. Only one of Google or Apple can be connected.',
    when: 'Connecting Google while Apple is connected, or Apple while Google is. Settings shows only the connected one.',
  },
  identityNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'That account isn’t connected.',
    when: 'No connected account of this candidate has that id.',
  },
  lastSignInMethod: {
    status: HttpStatus.CONFLICT,
    code: CODES.lastSignInMethod,
    message: 'This is your only way to log in. Set a password or connect another account first.',
    when: 'The account has no password and no other connected account.',
  },
  dataExportTooSoon: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    code: CODES.dataExportTooSoon,
    message: 'You can ask for your data once a day.',
    when: 'A request was made in the last 24 hours. Try again at `meta.nextRequestAt`.',
    meta: { nextRequestAt: '2026-12-16T10:15:00.000Z' },
  },
  dataExportUnavailable: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: CODES.dataExportUnavailable,
    message: 'Downloading your data isn’t available right now. Try again later.',
    when: 'Private file storage (R2_PRIVATE_BUCKET) isn’t configured on this server.',
  },
} as const satisfies Record<string, DocumentedError>;
