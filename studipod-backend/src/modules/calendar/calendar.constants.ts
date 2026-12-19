import { CalendarProvider as DbProvider } from '../../database/prisma/generated/client';

// Calendar connections (Settings › Connected accounts › Calendars): providers, scopes, the
// provider endpoints and the rules of the OAuth flow and the sync.

export const CALENDAR_PROVIDERS = ['google', 'microsoft'] as const;
export type CalendarProviderName = (typeof CALENDAR_PROVIDERS)[number];

export const isCalendarProvider = (value: string): value is CalendarProviderName =>
  (CALENDAR_PROVIDERS as readonly string[]).includes(value);

export const TO_DB_PROVIDER: Readonly<Record<CalendarProviderName, DbProvider>> = {
  google: DbProvider.GOOGLE,
  microsoft: DbProvider.MICROSOFT,
};

export const FROM_DB_PROVIDER: Readonly<Record<DbProvider, CalendarProviderName>> = {
  [DbProvider.GOOGLE]: 'google',
  [DbProvider.MICROSOFT]: 'microsoft',
};

/** How the calendar is named to the candidate (emails and notices). */
export const CALENDAR_NAMES: Readonly<Record<CalendarProviderName, string>> = {
  google: 'Google Calendar',
  microsoft: 'Outlook',
};

/**
 * Write-only scopes. Google: create, change and delete events (never read the calendar
 * list), plus openid and email for the account's email in Settings. Microsoft: calendar
 * write, offline access for a refresh token, and openid and email for the same label
 * (no User.Read needed).
 */
export const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
export const MICROSOFT_CALENDAR_SCOPE = 'Calendars.ReadWrite';

export const CALENDAR_SCOPES: Readonly<Record<CalendarProviderName, readonly string[]>> = {
  google: ['openid', 'email', GOOGLE_CALENDAR_SCOPE],
  microsoft: ['openid', 'email', 'offline_access', MICROSOFT_CALENDAR_SCOPE],
};

export const GOOGLE_ENDPOINTS = {
  authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  revoke: 'https://oauth2.googleapis.com/revoke',
  events: 'https://www.googleapis.com/calendar/v3/calendars/primary/events',
} as const;

export const microsoftEndpoints = (tenant: string) =>
  ({
    authorize: `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/authorize`,
    token: `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`,
    events: 'https://graph.microsoft.com/v1.0/me/events',
  }) as const;

const MINUTE_MS = 60_000;

export const CALENDAR_RULES = {
  /** The provider's sign-in must be finished within 10 minutes of Connect. */
  stateTtlMs: 10 * MINUTE_MS,
  /** Each call to Google or Microsoft gives up after 10 seconds. */
  requestTimeoutMs: 10_000,
  /** Access tokens are refreshed when they have less than a minute left. */
  refreshMarginMs: MINUTE_MS,
  /** Connecting adds at most this many upcoming sessions. */
  backfillLimit: 200,
  /** Disconnecting removes at most this many events, four at a time. */
  removeLimit: 500,
  removeConcurrency: 4,
} as const;

/** The HttpOnly cookie that ties the provider's redirect back to the browser that started. */
export const CALENDAR_OAUTH_COOKIE = 'studipod_calendar_oauth';

/** Why a connection is BROKEN. */
export const CALENDAR_PROBLEMS = { revoked: 'REVOKED' } as const;

/** The reasons the callback sends back to the webapp in `?reason=`. */
export type CalendarCallbackReason = 'denied' | 'expired' | 'permission' | 'failed' | 'unavailable';

export const CALENDAR_ERROR_CODES = {
  unavailable: 'CALENDAR_UNAVAILABLE',
  alreadyConnected: 'CALENDAR_ALREADY_CONNECTED',
} as const;

export const CALENDAR_AUDIT = {
  connected: 'candidate.calendar.connected',
  disconnected: 'candidate.calendar.disconnected',
} as const;
