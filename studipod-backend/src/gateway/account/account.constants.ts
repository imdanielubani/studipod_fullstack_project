// Settings › account in the webapp: personal information, change email, password, signed-in
// devices, sign-in methods and Download your data. Rules, error codes and audit event names.

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export const ACCOUNT_RULES = {
  /** Same as sign-up. */
  nameMaxLength: 100,
  emailMaxLength: 254,
  /** What a person may type for a mobile number, before it is reduced to E.164. */
  mobileInputMaxLength: 32,
  /** The emailed change-email link works once and lasts a day. */
  emailChangeTtlMs: DAY_MS,
  emailChangeResendCooldownMs: MINUTE_MS,
  emailChangeMaxResends: 5,
  /** "Active now" in the device list: the session was refreshed this recently. */
  activeNowWindowMs: 20 * MINUTE_MS,
  /** Download your data: one request a day; the file and its link last 7 days. */
  dataExportCooldownMs: DAY_MS,
  dataExportLinkTtlMs: 7 * DAY_MS,
  /** The link GET /account/data-export gives out (the emailed one lasts 7 days). */
  dataExportPageLinkTtlSeconds: 15 * 60,
  /** Data export history shown to administrators. */
  dataExportHistoryLimit: 10,
} as const;

/** Why a candidate session ended (stored on `user_sessions.revoked_reason`). */
export const ACCOUNT_SESSION_REVOKED_REASONS = {
  signedOutFromSettings: 'signed-out-from-settings',
  signedOutOthers: 'signed-out-others',
  passwordChanged: 'password-changed',
  emailChanged: 'email-changed',
  signedOutByAdmin: 'signed-out-by-admin',
} as const;

export const ACCOUNT_ERROR_CODES = {
  emailUnchanged: 'EMAIL_UNCHANGED',
  emailChangeNeedsPassword: 'EMAIL_CHANGE_NEEDS_PASSWORD',
  noEmailChange: 'NO_EMAIL_CHANGE',
  emailChangeLinkInvalid: 'EMAIL_CHANGE_LINK_INVALID',
  mobileInvalid: 'MOBILE_INVALID',
  noPassword: 'NO_PASSWORD',
  passwordReused: 'PASSWORD_REUSED',
  currentSession: 'CURRENT_SESSION',
  identityInUse: 'IDENTITY_IN_USE',
  providerAlreadyLinked: 'PROVIDER_ALREADY_LINKED',
  otherProviderLinked: 'OTHER_PROVIDER_LINKED',
  lastSignInMethod: 'LAST_SIGN_IN_METHOD',
  dataExportTooSoon: 'DATA_EXPORT_TOO_SOON',
  dataExportUnavailable: 'DATA_EXPORT_UNAVAILABLE',
} as const;

/**
 * Audit events about a candidate's own account. Each carries `metadata.userId`; none carries an
 * email address, a phone number or a token.
 */
export const ACCOUNT_AUDIT = {
  detailsChanged: 'candidate.account.details_changed',
  emailChangeRequested: 'candidate.account.email_change_requested',
  emailChangeCancelled: 'candidate.account.email_change_cancelled',
  emailChanged: 'candidate.account.email_changed',
  passwordChanged: 'candidate.account.password_changed',
  sessionEnded: 'candidate.account.session_ended',
  otherSessionsEnded: 'candidate.account.other_sessions_ended',
  identityLinked: 'candidate.account.identity_linked',
  identityUnlinked: 'candidate.account.identity_unlinked',
  dataExportRequested: 'candidate.account.data_export_requested',
} as const;
