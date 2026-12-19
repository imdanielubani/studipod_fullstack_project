import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { calendarConfig } from '../../../config/calendar.config';
import { CalendarHttp } from '../calendar-http';
import { CALENDAR_SCOPES, GOOGLE_CALENDAR_SCOPE, GOOGLE_ENDPOINTS } from '../calendar.constants';
import {
  CalendarProviderError,
  failureOf,
  postTokenForm,
  sendJson,
  type AuthorizeRequest,
  type CalendarEventInput,
  type CalendarProviderClient,
  type OAuthTokens,
} from './calendar-provider';

const RATE_LIMIT_REASONS = new Set(['rateLimitExceeded', 'userRateLimitExceeded', 'quotaExceeded']);

/** The event as Google Calendar takes it. The time zone only affects how Google shows it. */
export function googleEventBody(event: CalendarEventInput): Record<string, unknown> {
  const zone = event.timeZone ?? 'UTC';
  return {
    summary: event.title,
    description: event.description,
    start: { dateTime: event.startsAt.toISOString(), timeZone: zone },
    end: { dateTime: event.endsAt.toISOString(), timeZone: zone },
    source: { title: 'StudiPod', url: event.link },
    status: 'confirmed',
    reminders: { useDefault: true },
  };
}

/**
 * Google Calendar API v3 on the primary calendar, with the calendar.events scope only. Event
 * ids are chosen by StudiPod (lowercase hex, allowed by Google), so a create that is retried
 * finds the event made the first time.
 */
@Injectable()
export class GoogleCalendarClient implements CalendarProviderClient {
  readonly name = 'google' as const;

  constructor(
    @Inject(calendarConfig.KEY) private readonly config: ConfigType<typeof calendarConfig>,
    private readonly http: CalendarHttp,
  ) {}

  isConfigured(): boolean {
    return Boolean(this.config.google.clientId && this.config.google.clientSecret);
  }

  authorizeUrl({ state, codeChallenge, redirectUri }: AuthorizeRequest): string {
    const url = new URL(GOOGLE_ENDPOINTS.authorize);
    url.search = new URLSearchParams({
      client_id: this.config.google.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: CALENDAR_SCOPES.google.join(' '),
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      // A refresh token every time, and only the scopes asked for now.
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'false',
    }).toString();
    return url.toString();
  }

  exchangeCode(code: string, verifier: string, redirectUri: string): Promise<OAuthTokens> {
    return postTokenForm(this.request, GOOGLE_ENDPOINTS.token, {
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
      redirect_uri: redirectUri,
      client_id: this.config.google.clientId,
      client_secret: this.config.google.clientSecret,
    });
  }

  refresh(refreshToken: string): Promise<OAuthTokens> {
    return postTokenForm(this.request, GOOGLE_ENDPOINTS.token, {
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: this.config.google.clientId,
      client_secret: this.config.google.clientSecret,
    });
  }

  async revoke(refreshToken: string): Promise<void> {
    await this.request(GOOGLE_ENDPOINTS.revoke, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: refreshToken }).toString(),
    }).catch(() => undefined);
  }

  canWriteEvents(scope: string): boolean {
    return scope.split(/\s+/).includes(GOOGLE_CALENDAR_SCOPE);
  }

  async createEvent(accessToken: string, event: CalendarEventInput): Promise<string> {
    const response = await sendJson(
      this.request,
      'POST',
      `${GOOGLE_ENDPOINTS.events}?sendUpdates=none`,
      accessToken,
      { id: event.key, ...googleEventBody(event) },
    );
    // Made before (a retried job, or an event the candidate deleted): bring it up to date.
    if (response.status === 409) {
      await this.updateEvent(accessToken, event.key, event);
      return event.key;
    }
    await this.check(response, 'create');
    const body = (await response.json().catch(() => ({}))) as { id?: unknown };
    return typeof body.id === 'string' ? body.id : event.key;
  }

  async updateEvent(
    accessToken: string,
    eventId: string,
    event: CalendarEventInput,
  ): Promise<void> {
    const response = await sendJson(
      this.request,
      'PATCH',
      `${GOOGLE_ENDPOINTS.events}/${encodeURIComponent(eventId)}?sendUpdates=none`,
      accessToken,
      googleEventBody(event),
    );
    await this.check(response, 'update');
  }

  async deleteEvent(accessToken: string, eventId: string): Promise<void> {
    const response = await sendJson(
      this.request,
      'DELETE',
      `${GOOGLE_ENDPOINTS.events}/${encodeURIComponent(eventId)}?sendUpdates=none`,
      accessToken,
    );
    if (response.status === 404 || response.status === 410) return;
    await this.check(response, 'delete');
  }

  private readonly request = (url: string, init: RequestInit) => this.http.request(url, init);

  private async check(response: Response, action: string): Promise<void> {
    if (response.ok) return;
    const body = (await response.json().catch(() => ({}))) as {
      error?: { errors?: { reason?: string }[] };
    };
    const reason = body.error?.errors?.[0]?.reason ?? '';
    const failure = failureOf(response.status, RATE_LIMIT_REASONS.has(reason));
    throw new CalendarProviderError(
      failure,
      `Google Calendar ${action} answered ${response.status}${reason ? ` (${reason})` : ''}`,
    );
  }
}
