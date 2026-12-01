const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Rules for the signed-in administrator's own account (My profile and Security).
 * The dashboard form uses the same limits
 * (studipod-admin-dashboard/src/features/account/schemas/profile-schema.ts).
 */
export const ADMIN_ACCOUNT_RULES = {
  nameMaxLength: 50,
  displayNameMinLength: 2,
  displayNameMaxLength: 60,
  jobTitleMaxLength: 80,
  phoneMinDigits: 8,
  phoneMaxDigits: 15,
  /** Longest phone input, including spaces and separators. */
  phoneMaxLength: 32,
  /** Shown on the Security page; the dashboard warns when a password is older. */
  passwordMaxAgeDays: 90,
  /** How far back Sign-in activity goes. */
  activityWindowMs: 30 * DAY_MS,
  /** Most events returned by Sign-in activity. */
  activityMaxEvents: 100,
} as const;

/** Audit log action names for changes made from My profile and Security. */
export const ADMIN_ACCOUNT_AUDIT = {
  profileUpdated: 'admin.account.profile_updated',
  sessionSignedOut: 'admin.account.session_signed_out',
  otherSessionsSignedOut: 'admin.account.other_sessions_signed_out',
  signInReported: 'admin.account.sign_in_reported',
  photoUpdated: 'admin.account.photo_updated',
  photoRemoved: 'admin.account.photo_removed',
} as const;

export const ADMIN_ACCOUNT_ERROR_CODES = {
  currentSession: 'CURRENT_SESSION',
  photoInvalid: 'PHOTO_INVALID',
  photoTooLarge: 'PHOTO_TOO_LARGE',
} as const;

/** Multipart field that carries the profile photo. */
export const PROFILE_PHOTO_FIELD = 'photo';
