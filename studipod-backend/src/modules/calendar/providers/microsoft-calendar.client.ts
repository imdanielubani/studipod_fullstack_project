import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { calendarConfig } from '../../../config/calendar.config';
import { CalendarHttp } from '../calendar-http';
import {
  CALENDAR_SCOPES,
  MICROSOFT_CALENDAR_SCOPE,
  microsoftEndpoints,
} from '../calendar.constants';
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

/** Graph wants "2026-12-20T10:00:00.000" with the zone given separately. */
const graphTime = (at: Date) => ({ dateTime: at.toISOString().replace(/Z$/, ''), timeZone: 'UTC' });

/** The event as Microsoft Graph takes it. Outlook shows it in the person's own zone. */
export function graphEventBody(event: CalendarEventInput): Record<string, unknown> {
  return {
    subject: event.title,
    body: { contentType: 'text', content: event.description },
    start: graphTime(event.startsAt),
    end: graphTime(event.endsAt),
    isReminderOn: true,
    showAs: 'busy',
  };
}

/**
 * Microsoft Graph (Outlook calendar) with Calendars.ReadWrite and offline_access only. Creates
 * carry a transactionId (the same key every time) so Graph doesn't make a second copy when a
 * create is retried. Only for calendars: Microsoft is never a way to log in.
 */
@Injectable()
export class MicrosoftCalendarClient implements CalendarProviderClient {
  readonly name = 'microsoft' as const;

  constructor(
    @Inject(calendarConfig.KEY) private readonly config: ConfigType<typeof calendarConfig>,
    private readonly http: CalendarHttp,
  ) {}

  private get endpoints() {
    return microsoftEndpoints(this.config.microsoft.tenant);
  }

  isConfigured(): boolean {
    return Boolean(this.config.microsoft.clientId && this.config.microsoft.clientSecret);
  }

  authorizeUrl({ state, codeChallenge, redirectUri }: AuthorizeRequest): string {
    const url = new URL(this.endpoints.authorize);
    url.search = new URLSearchParams({
      client_id: this.config.microsoft.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      response_mode: 'query',
      scope: CALENDAR_SCOPES.microsoft.join(' '),
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString();
    return url.toString();
  }

  exchangeCode(code: string, verifier: string, redirectUri: string): Promise<OAuthTokens> {
    return postTokenForm(this.request, this.endpoints.token, {
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
      redirect_uri: redirectUri,
      client_id: this.config.microsoft.clientId,
      client_secret: this.config.microsoft.clientSecret,
      scope: CALENDAR_SCOPES.microsoft.join(' '),
    });
  }

  refresh(refreshToken: string): Promise<OAuthTokens> {
    return postTokenForm(this.request, this.endpoints.token, {
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: this.config.microsoft.clientId,
      client_secret: this.config.microsoft.clientSecret,
      scope: CALENDAR_SCOPES.microsoft.join(' '),
    });
  }

  /**
   * Microsoft has no endpoint that revokes one app's refresh token without signing the person
   * out everywhere, so StudiPod only deletes its copy. The person can remove the app at
   * https://account.live.com/consent/Manage or https://myapps.microsoft.com.
   */
  revoke(): Promise<void> {
    return Promise.resolve();
  }

  canWriteEvents(scope: string): boolean {
    return scope
      .toLowerCase()
      .split(/\s+/)
      .some((granted) => granted.endsWith(MICROSOFT_CALENDAR_SCOPE.toLowerCase()));
  }

  async createEvent(accessToken: string, event: CalendarEventInput): Promise<string> {
    const response = await sendJson(this.request, 'POST', this.endpoints.events, accessToken, {
      ...graphEventBody(event),
      transactionId: event.key,
    });
    await this.check(response, 'create');
    const body = (await response.json().catch(() => ({}))) as { id?: unknown };
    if (typeof body.id !== 'string') {
      throw new CalendarProviderError('retry', 'Outlook create returned no event id');
    }
    return body.id;
  }

  async updateEvent(
    accessToken: string,
    eventId: string,
    event: CalendarEventInput,
  ): Promise<void> {
    const response = await sendJson(
      this.request,
      'PATCH',
      `${this.endpoints.events}/${encodeURIComponent(eventId)}`,
      accessToken,
      graphEventBody(event),
    );
    await this.check(response, 'update');
  }

  async deleteEvent(accessToken: string, eventId: string): Promise<void> {
    const response = await sendJson(
      this.request,
      'DELETE',
      `${this.endpoints.events}/${encodeURIComponent(eventId)}`,
      accessToken,
    );
    if (response.status === 404 || response.status === 410) return;
    await this.check(response, 'delete');
  }

  private readonly request = (url: string, init: RequestInit) => this.http.request(url, init);

  private async check(response: Response, action: string): Promise<void> {
    if (response.ok) return;
    const body = (await response.json().catch(() => ({}))) as { error?: { code?: string } };
    const code = body.error?.code ?? '';
    const failure = failureOf(response.status, /throttl|toomany/i.test(code));
    throw new CalendarProviderError(
      failure,
      `Outlook ${action} answered ${response.status}${code ? ` (${code})` : ''}`,
    );
  }
}
