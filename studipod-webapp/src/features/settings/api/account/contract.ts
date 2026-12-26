import type { Candidate, SsoProvider } from '@/features/authentication/api/contract';
import type { ClockFormat } from '@/lib/utilities/clock';
import type { DateFormat, WeekStart } from '@/lib/utilities/date-preferences';

/**
 * Settings › Personal information, Password & security, Connected accounts and Download your
 * data: what the webapp needs from studipod-backend (`src/gateway/account`, Swagger tags
 * "Account settings" and "Download your data"). Every route needs the access token, except
 * opening the emailed change-email link.
 */

export type PendingEmail = {
  email: string;
  sentAt: string;
  /** The link stops working then (24 hours after it was sent). */
  expiresAt: string;
  /** When Resend works again (60 seconds after each link). */
  resendAvailableAt: string;
};

export type Account = {
  firstName: string;
  lastName: string;
  email: string;
  emailVerified: boolean;
  /** E.164 ("+447700900123"), or null when not added. */
  mobile: string | null;
  /** ISO country from onboarding: a number typed without +code is read as its. */
  homeCountry: string | null;
  pendingEmail: PendingEmail | null;
  /** False for accounts that only log in with Google or Apple. */
  hasPassword: boolean;
  passwordChangedAt: string | null;
  /** The session candidate, so the rest of the app shows a new name at once. */
  candidate: Candidate;
};

export type AccountChange = {
  firstName?: string;
  lastName?: string;
  /** Empty or null removes the number. */
  mobile?: string | null;
};

export type EmailChanged = { email: string; sessionsEnded: number };
export type PasswordChanged = { passwordChangedAt: string; sessionsEnded: number };

export type DeviceKind = 'DESKTOP' | 'MOBILE' | 'TABLET';

/** One device that is logged in. Never its network address. */
export type DeviceSession = {
  id: string;
  /** "Chrome on macOS". */
  device: string;
  kind: DeviceKind;
  /** "London, GB", or null when unknown. */
  location: string | null;
  signedInAt: string;
  /** Approximate. */
  lastActiveAt: string;
  isActiveNow: boolean;
  isCurrent: boolean;
};

export type LinkedAccount = {
  id: string;
  provider: SsoProvider;
  /** The email the provider reported when it was connected. */
  email: string;
  linkedAt: string;
  lastUsedAt: string;
};

export type SignInMethods = {
  email: string;
  hasPassword: boolean;
  linked: LinkedAccount[];
  /**
   * The Google and Apple rows Connected accounts shows: both until one is connected, then
   * only the connected one (both when both are connected). See `visibleSignInProviders`.
   */
  providers: SsoProvider[];
};

/** The calendar StudiPod can add sessions to (one way: it never reads it). Google only. */
export const CALENDAR_PROVIDERS = ['google'] as const;
export type CalendarProvider = (typeof CALENDAR_PROVIDERS)[number];

export type CalendarConnectionStatus = 'not_connected' | 'connected' | 'broken';

/** One calendar connection (studipod-backend `GET /calendar/connections`). Never a token. */
export type CalendarConnection = {
  provider: CalendarProvider;
  /** False: StudiPod can't connect this calendar yet. */
  available: boolean;
  status: CalendarConnectionStatus;
  /** The calendar account's email, when known. */
  accountEmail: string | null;
  connectedAt: string | null;
  /** The last time a session was written to the calendar. */
  lastSyncedAt: string | null;
  /** Why it is broken: access was removed or ran out. */
  problem: 'revoked' | null;
};

/** Where the provider sends the person back to after they answer. */
export type CalendarReturnTo = 'settings' | 'calendar';

/**
 * Connecting: the API answers with the provider's page, which the browser opens, or (when no
 * page is needed) the connection itself.
 */
export type CalendarConnectStart =
  | { kind: 'redirect'; authorizeUrl: string }
  | { kind: 'connected'; connection: CalendarConnection };

export const DATA_EXPORT_STATES = ['none', 'preparing', 'ready', 'failed', 'expired'] as const;
export type DataExportState = (typeof DATA_EXPORT_STATES)[number];

export type DataExport = {
  status: DataExportState;
  requestedAt: string | null;
  readyAt: string | null;
  /** The file and the emailed link stop working then. */
  expiresAt: string | null;
  sizeBytes: number | null;
  /** When another request is allowed (once a day); null when it is now. */
  nextRequestAt: string | null;
  /** While ready: a link that works for 15 minutes. */
  download: { url: string; expiresAt: string } | null;
};

/** Two-step verification (an authenticator app). Never the secret once it is on. */
export type TwoStepStatus = {
  enabled: boolean;
  enabledAt: string | null;
  /** Unused recovery codes (0 while off). */
  recoveryCodesLeft: number;
};

/** A key for the authenticator app, waiting for its first code (15 minutes). */
export type TwoStepSetup = {
  /** Base32, for typing into the app by hand. */
  secret: string;
  /** Drawn as a QR code for the app to scan. */
  otpauthUri: string;
  expiresAt: string;
};

/** Single-use recovery codes, shown once: the API keeps only a hash of each. */
export type RecoveryCodes = { recoveryCodes: string[]; generatedAt: string };
export type TwoStepEnabled = RecoveryCodes & { enabledAt: string };

/** Turning off: the password (when there is one) and a code or a recovery code. */
export type TwoStepTurnOff = { password?: string; code?: string; recoveryCode?: string };

/**
 * Settings › Language & region, saved to the account (studipod-backend
 * `GET /account/preferences`). The defaults until something is saved: en-GB, 12-hour,
 * "Thu 26 Nov 2026" and weeks from Monday.
 */
export type AccountPreferences = {
  language: 'en-GB';
  timeFormat: ClockFormat;
  dateFormat: DateFormat;
  weekStart: WeekStart;
  /** Calendar's second timezone (IANA, "America/New_York"); null shows none. */
  secondTimeZone: string | null;
  /** When a choice was last saved; null while the defaults apply. */
  updatedAt: string | null;
  /** Cookie choices; null until the candidate makes one. Strictly necessary are always on. */
  cookies: { preferences: boolean; analytics: boolean } | null;
  consentUpdatedAt: string | null;
};

/** Where a cookie choice was made (kept in the account's consent history). */
export type ConsentSource = 'banner' | 'settings' | 'sign-in';

export const DEFAULT_ACCOUNT_PREFERENCES: AccountPreferences = {
  language: 'en-GB',
  timeFormat: '12h',
  dateFormat: 'weekday',
  weekStart: 'monday',
  secondTimeZone: null,
  updatedAt: null,
  cookies: null,
  consentUpdatedAt: null,
};

/** Only what changes. */
export type AccountPreferencesChange = Partial<
  Pick<
    AccountPreferences,
    'language' | 'timeFormat' | 'dateFormat' | 'weekStart' | 'secondTimeZone'
  >
>;

/** Stable error codes the screens branch on (`ApiError.code`). */
export const ACCOUNT_ERROR_CODES = {
  unavailable: 'ACCOUNT_UNAVAILABLE',
  mobileInvalid: 'MOBILE_INVALID',
  emailUnchanged: 'EMAIL_UNCHANGED',
  emailAlreadyRegistered: 'EMAIL_ALREADY_REGISTERED',
  emailChangeNeedsPassword: 'EMAIL_CHANGE_NEEDS_PASSWORD',
  noEmailChange: 'NO_EMAIL_CHANGE',
  resendTooSoon: 'RESEND_TOO_SOON',
  linkInvalid: 'EMAIL_CHANGE_LINK_INVALID',
  passwordIncorrect: 'PASSWORD_INCORRECT',
  passwordReused: 'PASSWORD_REUSED',
  accountLocked: 'ACCOUNT_LOCKED',
  noPassword: 'NO_PASSWORD',
  currentSession: 'CURRENT_SESSION',
  identityInUse: 'IDENTITY_IN_USE',
  providerAlreadyLinked: 'PROVIDER_ALREADY_LINKED',
  otherProviderLinked: 'OTHER_PROVIDER_LINKED',
  calendarUnavailable: 'CALENDAR_UNAVAILABLE',
  calendarAlreadyConnected: 'CALENDAR_ALREADY_CONNECTED',
  lastSignInMethod: 'LAST_SIGN_IN_METHOD',
  ssoCancelled: 'SSO_CANCELLED',
  ssoFailed: 'SSO_FAILED',
  ssoUnavailable: 'SSO_UNAVAILABLE',
  dataExportTooSoon: 'DATA_EXPORT_TOO_SOON',
  dataExportUnavailable: 'DATA_EXPORT_UNAVAILABLE',
  twoStepAlreadyOn: 'TWO_STEP_ALREADY_ON',
  twoStepNotOn: 'TWO_STEP_NOT_ON',
  twoStepSetupExpired: 'TWO_STEP_SETUP_EXPIRED',
  twoStepCodeIncorrect: 'TWO_STEP_CODE_INCORRECT',
  twoStepConfirmationRequired: 'TWO_STEP_CONFIRMATION_REQUIRED',
} as const;

export interface AccountApi {
  getAccount(): Promise<Account>;
  updateAccount(change: AccountChange): Promise<Account>;
  /** Sends a link to the new address; the email changes only when it is opened. */
  requestEmailChange(input: { newEmail: string; password?: string }): Promise<PendingEmail>;
  resendEmailChange(): Promise<PendingEmail>;
  cancelEmailChange(): Promise<void>;
  /** Opening the emailed link; works signed in or not. */
  confirmEmailChange(token: string): Promise<EmailChanged>;
  changePassword(input: { currentPassword: string; newPassword: string }): Promise<PasswordChanged>;
  /** Accounts without a password: emails a link to set one (the reset link). */
  sendSetPasswordLink(email: string): Promise<void>;
  listDevices(): Promise<DeviceSession[]>;
  logOutDevice(sessionId: string): Promise<void>;
  logOutOtherDevices(): Promise<{ ended: number }>;
  signInMethods(): Promise<SignInMethods>;
  /** Opens the provider's pop-up, then connects that account. */
  connect(provider: SsoProvider, signal: AbortSignal): Promise<SignInMethods>;
  disconnect(identityId: string): Promise<SignInMethods>;
  dataExport(): Promise<DataExport>;
  requestDataExport(): Promise<DataExport>;
  twoStepStatus(): Promise<TwoStepStatus>;
  /** A new key; while on, TWO_STEP_ALREADY_ON (turn it off first). */
  startTwoStepSetup(): Promise<TwoStepSetup>;
  /** The first code from the app turns it on and returns the recovery codes once. */
  confirmTwoStepSetup(code: string): Promise<TwoStepEnabled>;
  /** Needs a code from the app or the password; the old codes stop working. */
  regenerateRecoveryCodes(proof: { code?: string; password?: string }): Promise<RecoveryCodes>;
  turnOffTwoStep(proof: TwoStepTurnOff): Promise<TwoStepStatus>;
  /** Google Calendar. */
  calendarConnections(): Promise<CalendarConnection[]>;
  connectCalendar(
    provider: CalendarProvider,
    returnTo: CalendarReturnTo,
  ): Promise<CalendarConnectStart>;
  /** `removeEvents`: also delete the sessions StudiPod added to that calendar. */
  disconnectCalendar(
    provider: CalendarProvider,
    removeEvents: boolean,
  ): Promise<CalendarConnection>;
  /** Language & region: the saved choices, or the defaults. */
  preferences(): Promise<AccountPreferences>;
  /** Saves only what changes; returns every choice. */
  updatePreferences(change: AccountPreferencesChange): Promise<AccountPreferences>;
  /** Saves the cookie choices and adds them to the consent history; returns every choice. */
  saveCookieChoices(
    choices: { preferences: boolean; analytics: boolean },
    source: ConsentSource,
  ): Promise<AccountPreferences>;
}
