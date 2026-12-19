import type { ConfigType } from '@nestjs/config';
import type { calendarConfig } from '../../../config/calendar.config';
import type { CalendarHttp } from '../calendar-http';
import { CalendarProviderError, failureOf, postTokenForm } from './calendar-provider';
import { GoogleCalendarClient } from './google-calendar.client';
import { MicrosoftCalendarClient } from './microsoft-calendar.client';

const CONFIG = {
  google: { clientId: 'google-id', clientSecret: 'google-secret' },
  microsoft: { clientId: 'ms-id', clientSecret: 'ms-secret', tenant: 'common' },
} satisfies ConfigType<typeof calendarConfig>;

const EVENT = {
  key: 'studipodabc123',
  title: 'StudiPod session with Daniel Ubani',
  description: 'Open the session on StudiPod: https://app.studipod.com/sessions/s1',
  startsAt: new Date('2026-12-21T18:00:00.000Z'),
  endsAt: new Date('2026-12-21T19:00:00.000Z'),
  timeZone: 'Europe/London',
  link: 'https://app.studipod.com/sessions/s1',
};

const bodyText = (body: unknown): string => (typeof body === 'string' ? body : '');

const json = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function fakeHttp(...responses: Response[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const http = {
    request: jest.fn((url: string, init: RequestInit) => {
      calls.push({ url, init });
      return Promise.resolve(responses.shift() ?? json(500));
    }),
  };
  return { http: http as unknown as CalendarHttp, calls };
}

describe('failureOf', () => {
  it('sorts provider answers into what the sync does next', () => {
    expect(failureOf(401, false)).toBe('unauthorized');
    expect(failureOf(404, false)).toBe('gone');
    expect(failureOf(410, false)).toBe('gone');
    expect(failureOf(403, false)).toBe('revoked');
    expect(failureOf(403, true)).toBe('retry');
    expect(failureOf(429, false)).toBe('retry');
    expect(failureOf(503, false)).toBe('retry');
  });
});

describe('postTokenForm', () => {
  it('reads the tokens and when the access token runs out', async () => {
    const { http } = fakeHttp(
      json(200, { access_token: 'a', refresh_token: 'r', expires_in: 60, scope: 's' }),
    );
    const now = new Date('2026-12-19T10:00:00Z');
    const tokens = await postTokenForm((u, i) => http.request(u, i), 'https://t', {}, now);
    expect(tokens).toMatchObject({ accessToken: 'a', refreshToken: 'r', scope: 's' });
    expect(tokens.expiresAt).toEqual(new Date('2026-12-19T10:01:00Z'));
  });

  it('treats invalid_grant as revoked and other refusals as retry', async () => {
    const revoked = fakeHttp(json(400, { error: 'invalid_grant' }));
    await expect(
      postTokenForm((u, i) => revoked.http.request(u, i), 'https://t', {}),
    ).rejects.toMatchObject({ failure: 'revoked' });
    const outage = fakeHttp(json(503, { error: 'temporarily_unavailable' }));
    await expect(
      postTokenForm((u, i) => outage.http.request(u, i), 'https://t', {}),
    ).rejects.toMatchObject({ failure: 'retry' });
  });
});

describe('GoogleCalendarClient', () => {
  it('asks only to write events, with PKCE, offline access and a fresh consent', () => {
    const { http } = fakeHttp();
    const url = new URL(
      new GoogleCalendarClient(CONFIG, http).authorizeUrl({
        state: 'st',
        codeChallenge: 'ch',
        redirectUri: 'https://apidev.studipod.com/api/v1/calendar/google/callback',
      }),
    );
    expect(url.searchParams.get('scope')).toBe(
      'openid email https://www.googleapis.com/auth/calendar.events',
    );
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('prompt')).toBe('consent');
    expect(url.searchParams.get('state')).toBe('st');
  });

  it('creates with StudiPod’s id and brings an existing one up to date on 409', async () => {
    const { http, calls } = fakeHttp(json(409), json(200, { id: EVENT.key }));
    const id = await new GoogleCalendarClient(CONFIG, http).createEvent('token', EVENT);
    expect(id).toBe(EVENT.key);
    expect(calls.map((call) => call.init.method)).toEqual(['POST', 'PATCH']);
    const body = JSON.parse(bodyText(calls[0]?.init.body)) as Record<string, unknown>;
    expect(body).toMatchObject({
      id: EVENT.key,
      summary: EVENT.title,
      start: { dateTime: '2026-12-21T18:00:00.000Z', timeZone: 'Europe/London' },
    });
    expect(calls[1]?.url).toContain(`/events/${EVENT.key}`);
  });

  it('counts an event that is already gone as deleted, and reports the rest', async () => {
    const { http } = fakeHttp(
      json(410),
      json(403, { error: { errors: [{ reason: 'rateLimitExceeded' }] } }),
    );
    const client = new GoogleCalendarClient(CONFIG, http);
    await expect(client.deleteEvent('token', 'e1')).resolves.toBeUndefined();
    await expect(client.deleteEvent('token', 'e2')).rejects.toBeInstanceOf(CalendarProviderError);
  });

  it('is available only with a client ID and secret', () => {
    const { http } = fakeHttp();
    expect(new GoogleCalendarClient(CONFIG, http).isConfigured()).toBe(true);
    const empty = { ...CONFIG, google: { clientId: '', clientSecret: '' } };
    expect(new GoogleCalendarClient(empty, http).isConfigured()).toBe(false);
  });
});

describe('MicrosoftCalendarClient', () => {
  it('asks for calendar write and offline access only, on the configured tenant', () => {
    const { http } = fakeHttp();
    const url = new URL(
      new MicrosoftCalendarClient(CONFIG, http).authorizeUrl({
        state: 'st',
        codeChallenge: 'ch',
        redirectUri: 'https://apidev.studipod.com/api/v1/calendar/microsoft/callback',
      }),
    );
    expect(url.pathname).toBe('/common/oauth2/v2.0/authorize');
    expect(url.searchParams.get('scope')).toBe('openid email offline_access Calendars.ReadWrite');
    expect(url.searchParams.get('scope')).not.toContain('User.Read');
  });

  it('knows whether the granted scopes let it write', () => {
    const client = new MicrosoftCalendarClient(CONFIG, fakeHttp().http);
    expect(client.canWriteEvents('https://graph.microsoft.com/Calendars.ReadWrite openid')).toBe(
      true,
    );
    expect(client.canWriteEvents('openid email')).toBe(false);
  });

  it('creates with a transaction id, in UTC, and returns Graph’s id', async () => {
    const { http, calls } = fakeHttp(json(201, { id: 'AAMkAD' }));
    const id = await new MicrosoftCalendarClient(CONFIG, http).createEvent('token', EVENT);
    expect(id).toBe('AAMkAD');
    const body = JSON.parse(bodyText(calls[0]?.init.body)) as Record<string, unknown>;
    expect(body).toMatchObject({
      subject: EVENT.title,
      transactionId: EVENT.key,
      start: { dateTime: '2026-12-21T18:00:00.000', timeZone: 'UTC' },
    });
  });
});
