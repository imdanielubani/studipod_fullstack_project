import { z } from 'zod';

/**
 * The signed-in administrator's own account: profile, sessions, sign-in
 * activity and password. See docs/api/admin-account-contract.md; implemented in
 * studipod-backend under /api/v1/admin/me.
 */
export const ACCOUNT_ENDPOINTS = {
  profile: 'admin/me/profile',
  sessions: 'admin/me/sessions',
  session: (sessionId: string) => `admin/me/sessions/${encodeURIComponent(sessionId)}`,
  signOutOtherSessions: 'admin/me/sessions/sign-out-others',
  signInActivity: 'admin/me/sign-in-activity',
  reportSignInEvent: (eventId: string) =>
    `admin/me/sign-in-activity/${encodeURIComponent(eventId)}/report`,
  password: 'admin/me/password',
  photo: 'admin/me/photo',
} as const;

/** Error codes the account screens branch on (shared with the auth API where they overlap). */
export const ACCOUNT_ERROR_CODES = {
  validation: 'VALIDATION_FAILED',
  invalidCredentials: 'INVALID_CREDENTIALS',
  accountLocked: 'ACCOUNT_LOCKED',
  passwordPolicy: 'PASSWORD_POLICY_VIOLATION',
  photoInvalid: 'PHOTO_INVALID',
  photoTooLarge: 'PHOTO_TOO_LARGE',
  serviceUnavailable: 'SERVICE_UNAVAILABLE',
} as const;

/** Profile photo limits; the backend applies the same ones. */
export const PROFILE_PHOTO_RULES = {
  maxBytes: 5 * 1024 * 1024,
  acceptedTypes: ['image/jpeg', 'image/png', 'image/webp'],
  minDimension: 128,
} as const;

/** `meta.reason` of PHOTO_INVALID. */
export const photoInvalidMetaSchema = z.object({
  reason: z.enum(['NOT_AN_IMAGE', 'UNSUPPORTED_FORMAT', 'TOO_SMALL']),
});

const isoDateTime = z.iso.datetime({ offset: true });

export const accountProfileSchema = z.object({
  /** Public admin ID shown on the profile, for example "adm_01HV3QK9". */
  id: z.string().min(1),
  email: z.email(),
  firstName: z.string(),
  lastName: z.string(),
  displayName: z.string().nullable(),
  jobTitle: z.string().nullable(),
  /** Security-alert phone, masked by the backend, for example "+234 803 ••• 4214". */
  phoneMasked: z.string().nullable(),
  /** Square photo; null (or absent from an older backend) shows initials. */
  // A malformed URL shows initials instead of failing the whole response.
  photoUrl: z.url().nullable().optional().catch(null),
  status: z.enum(['ACTIVE', 'DISABLED']),
  roles: z.array(z.string()),
  permissionCount: z.number().int().min(0),
  sensitivePermissionCount: z.number().int().min(0),
  memberSince: isoDateTime,
  /** IANA time zone, for example "Africa/Lagos". */
  timeZone: z.string().min(1),
  lastSignIn: z.object({ at: isoDateTime, location: z.string().nullable() }).nullable(),
  password: z.object({
    lastChangedAt: isoDateTime,
    /** Passwords must be changed this often. */
    maxAgeDays: z.number().int().positive(),
  }),
});
export type AccountProfile = z.infer<typeof accountProfileSchema>;

/** Fields the administrator may change. `phone` is omitted to keep the saved number. */
export type ProfileUpdate = {
  firstName: string;
  lastName: string;
  displayName: string | null;
  jobTitle: string | null;
  phone?: string | null;
};

const deviceSchema = z.object({
  /** For example "Chrome on Windows 11". */
  label: z.string().min(1),
  kind: z.enum(['DESKTOP', 'MOBILE', 'TABLET']),
});

export const accountSessionSchema = z.object({
  id: z.string().min(1),
  device: deviceSchema,
  location: z.string().nullable(),
  /** Masked IP, for example "102.89.•••.14". */
  ipMasked: z.string().nullable(),
  lastActiveAt: isoDateTime,
  isCurrent: z.boolean(),
});
export type AccountSession = z.infer<typeof accountSessionSchema>;
export const accountSessionsSchema = z.array(accountSessionSchema);

export const signInEventSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['SIGN_IN_SUCCEEDED', 'SIGN_IN_FAILED', 'PASSWORD_CHANGED']),
  at: isoDateTime,
  deviceLabel: z.string().nullable(),
  location: z.string().nullable(),
  ipMasked: z.string().nullable(),
  /** Failed attempts only, for example "WRONG_PASSWORD". */
  failureReason: z.enum(['WRONG_PASSWORD', 'WRONG_CODE', 'ACCOUNT_LOCKED']).nullable(),
  /** Password changes only: how many other sessions were signed out. */
  otherSessionsSignedOut: z.number().int().min(0).nullable(),
  /** Failed attempts the administrator reported as "This wasn't me". */
  reportedAt: isoDateTime.nullable(),
});
export type SignInEvent = z.infer<typeof signInEventSchema>;
export const signInActivitySchema = z.array(signInEventSchema);

export const signedOutSessionsSchema = z.object({ signedOutCount: z.number().int().min(0) });
export const passwordChangedSchema = z.object({
  otherSessionsSignedOut: z.number().int().min(0),
});
export type PasswordChanged = z.infer<typeof passwordChangedSchema>;

/** Operations the account screens need. Implemented over HTTP, or by the development mock. */
export interface AccountApi {
  getProfile(): Promise<AccountProfile>;
  updateProfile(update: ProfileUpdate): Promise<AccountProfile>;
  listSessions(): Promise<AccountSession[]>;
  signOutSession(sessionId: string): Promise<void>;
  signOutOtherSessions(): Promise<{ signedOutCount: number }>;
  /** Sign-ins, failed attempts and password changes from the last 30 days, newest first. */
  listSignInActivity(): Promise<SignInEvent[]>;
  reportSignInEvent(eventId: string): Promise<void>;
  changePassword(input: { currentPassword: string; newPassword: string }): Promise<PasswordChanged>;
  /** Uploads or replaces the profile photo; resolves to the updated profile. */
  uploadPhoto(photo: File): Promise<AccountProfile>;
  removePhoto(): Promise<void>;
}
