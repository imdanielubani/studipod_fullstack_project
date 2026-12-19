import type { CalendarProviderName } from '../calendar.constants';

/**
 * What went wrong talking to a provider:
 * - `unauthorized`: the access token was refused (refresh it and try once more);
 * - `revoked`: the refresh token or the permission is gone (the connection is broken);
 * - `gone`: the event no longer exists;
 * - `retry`: anything else (rate limits, outages, timeouts): the job is retried later.
 */
export type CalendarFailure = 'unauthorized' | 'revoked' | 'gone' | 'retry';

export class CalendarProviderError extends Error {
  constructor(
    readonly failure: CalendarFailure,
    message: string,
  ) {
    super(message);
    this.name = 'CalendarProviderError';
  }
}

export interface OAuthTokens {
  readonly accessToken: string;
  /** Null when the provider kept the old one (refreshes usually do). */
  readonly refreshToken: string | null;
  readonly expiresAt: Date;
  readonly scope: string;
  readonly idToken?: string;
}

/** A StudiPod session as it is written to the calendar. */
export interface CalendarEventInput {
  /** Stable for this connection and session: makes creating twice harmless. */
  readonly key: string;
  readonly title: string;
  readonly description: string;
  readonly startsAt: Date;
  readonly endsAt: Date;
  /** The candidate's time zone (IANA), or null for UTC. */
  readonly timeZone: string | null;
  readonly link: string;
}

export interface AuthorizeRequest {
  readonly state: string;
  readonly codeChallenge: string;
  readonly redirectUri: string;
}

/** Google Calendar or Microsoft Graph, through CalendarHttp. */
export interface CalendarProviderClient {
  readonly name: CalendarProviderName;
  isConfigured(): boolean;
  authorizeUrl(request: AuthorizeRequest): string;
  exchangeCode(code: string, verifier: string, redirectUri: string): Promise<OAuthTokens>;
  refresh(refreshToken: string): Promise<OAuthTokens>;
  /** Best effort: tells the provider to forget the grant, when it can. */
  revoke(refreshToken: string): Promise<void>;
  /** True when the granted scopes let StudiPod write events. */
  canWriteEvents(scope: string): boolean;
  /** Creates the event (or finds the one created before with the same key); its id. */
  createEvent(accessToken: string, event: CalendarEventInput): Promise<string>;
  updateEvent(accessToken: string, eventId: string, event: CalendarEventInput): Promise<void>;
  /** An event that is already gone counts as deleted. */
  deleteEvent(accessToken: string, eventId: string): Promise<void>;
}

interface TokenResponse {
  readonly access_token?: unknown;
  readonly refresh_token?: unknown;
  readonly expires_in?: unknown;
  readonly scope?: unknown;
  readonly id_token?: unknown;
  readonly error?: unknown;
}

const DEFAULT_TOKEN_SECONDS = 3600;

/**
 * Posts a form to a token endpoint. `invalid_grant` (a refresh token that was revoked or ran
 * out, or a used code) is `revoked`; other refusals and outages are `retry`.
 */
export async function postTokenForm(
  request: (url: string, init: RequestInit) => Promise<Response>,
  url: string,
  form: Readonly<Record<string, string>>,
  now: Date = new Date(),
): Promise<OAuthTokens> {
  let response: Response;
  try {
    response = await request(url, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams(form).toString(),
    });
  } catch (error: unknown) {
    throw new CalendarProviderError('retry', `Token endpoint unreachable: ${String(error)}`);
  }
  const body = (await response.json().catch(() => ({}))) as TokenResponse;
  if (!response.ok || typeof body.access_token !== 'string') {
    const code = typeof body.error === 'string' ? body.error : `HTTP ${response.status}`;
    const failure = code === 'invalid_grant' ? 'revoked' : 'retry';
    throw new CalendarProviderError(failure, `Token request refused: ${code}`);
  }
  const seconds =
    typeof body.expires_in === 'number' && body.expires_in > 0
      ? body.expires_in
      : DEFAULT_TOKEN_SECONDS;
  return {
    accessToken: body.access_token,
    refreshToken: typeof body.refresh_token === 'string' ? body.refresh_token : null,
    expiresAt: new Date(now.getTime() + seconds * 1000),
    scope: typeof body.scope === 'string' ? body.scope : '',
    ...(typeof body.id_token === 'string' ? { idToken: body.id_token } : {}),
  };
}

/** Sends a JSON call to a calendar API; returns the response (errors are left to the caller). */
export async function sendJson(
  request: (url: string, init: RequestInit) => Promise<Response>,
  method: string,
  url: string,
  accessToken: string,
  body?: unknown,
): Promise<Response> {
  try {
    return await request(url, {
      method,
      headers: {
        authorization: `Bearer ${accessToken}`,
        accept: 'application/json',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch (error: unknown) {
    throw new CalendarProviderError(
      'retry',
      `${method} ${new URL(url).host} failed: ${String(error)}`,
    );
  }
}

const RETRY_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

/** The failure for an unsuccessful calendar API response. */
export function failureOf(status: number, rateLimited: boolean): CalendarFailure {
  if (status === 401) return 'unauthorized';
  if (status === 404 || status === 410) return 'gone';
  if (status === 403) return rateLimited ? 'retry' : 'revoked';
  if (RETRY_STATUSES.has(status)) return 'retry';
  return 'retry';
}
