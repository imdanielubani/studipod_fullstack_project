import type { ConfigType } from '@nestjs/config';
import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { appConfig } from '../../src/config/app.config';
import { calendarConfig } from '../../src/config/calendar.config';
import { CalendarHttp } from '../../src/modules/calendar/calendar-http';
import { CalendarSyncService } from '../../src/modules/calendar/calendar-sync.service';
import { codeChallenge } from '../../src/modules/calendar/oauth-pkce';
import { CalendarProducer } from '../../src/queues/producers/calendar.producer';
import { createTestApp, resetState, WEBAPP_ORIGIN, type TestApp } from './support/test-app';

// Settings › Connected accounts › Calendars (src/gateway/calendar, src/modules/calendar):
// connecting Google Calendar with OAuth and PKCE, and the one-way sync of sessions done by the
// worker's "calendar" jobs. Google is played by FakeGoogle behind CalendarHttp; the jobs are
// run directly instead of through Valkey.

jest.setTimeout(120_000);

Object.assign(process.env, {
  GOOGLE_CALENDAR_CLIENT_ID: 'e2e-google-calendar',
  GOOGLE_CALENDAR_CLIENT_SECRET: 'e2e-google-calendar-secret',
});

const API = '/api/v1';
const COOKIE = 'studipod_calendar_oauth';
const GOOGLE_EVENTS = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const GOOGLE_SCOPE = 'openid email https://www.googleapis.com/auth/calendar.events';

const bodyText = (body: unknown): string => (typeof body === 'string' ? body : '');

const idToken = (email: string) =>
  `e30.${Buffer.from(JSON.stringify({ email })).toString('base64url')}.sig`;

interface FakeEvent {
  readonly body: Record<string, unknown>;
}

/** Google's token endpoint and Calendar API, in memory. */
class FakeGoogle {
  readonly google = new Map<string, FakeEvent>();
  readonly validAccess = new Set<string>();
  readonly revokedRefresh = new Set<string>();
  readonly revokedAtGoogle: string[] = [];
  readonly verifiers: string[] = [];
  /** What the next code exchange answers, by code. */
  readonly codes = new Map<string, { scope: string; email: string }>();
  private issued = 0;

  handle(url: string, init: RequestInit): Promise<Response> {
    return Promise.resolve(this.answer(url, init));
  }

  private answer(url: string, init: RequestInit): Response {
    const method = init.method ?? 'GET';
    const target = new URL(url);
    if (url === 'https://oauth2.googleapis.com/token') {
      return this.token(new URLSearchParams(bodyText(init.body)));
    }
    if (url === 'https://oauth2.googleapis.com/revoke') {
      this.revokedAtGoogle.push(new URLSearchParams(bodyText(init.body)).get('token') ?? '');
      return json(200, {});
    }
    const bearer = String((init.headers as Record<string, string>).authorization ?? '').slice(7);
    if (!this.validAccess.has(bearer))
      return json(401, { error: { code: 'InvalidAuthenticationToken' } });
    const body = init.body ? (JSON.parse(bodyText(init.body)) as Record<string, unknown>) : {};
    const store = this.google;
    const id = decodeURIComponent(
      target.pathname.slice(new URL(GOOGLE_EVENTS).pathname.length + 1),
    );
    if (method === 'POST') {
      const newId = String(body.id);
      if (store.has(newId)) return json(409, {});
      store.set(newId, { body });
      return json(200, { id: newId });
    }
    const existing = store.get(id);
    if (!existing) return json(404, {});
    if (method === 'PATCH') {
      store.set(id, { body: { ...existing.body, ...body } });
      return json(200, { id });
    }
    store.delete(id);
    return new Response(null, { status: 204 });
  }

  private token(form: URLSearchParams): Response {
    const prefix = 'g';
    if (form.get('grant_type') === 'refresh_token') {
      const refresh = form.get('refresh_token') ?? '';
      if (this.revokedRefresh.has(refresh)) return json(400, { error: 'invalid_grant' });
      return json(200, { access_token: this.access(prefix), expires_in: 3600 });
    }
    const code = form.get('code') ?? '';
    const answer = this.codes.get(code);
    if (!answer) return json(400, { error: 'invalid_grant' });
    this.verifiers.push(form.get('code_verifier') ?? '');
    return json(200, {
      access_token: this.access(prefix),
      refresh_token: `${prefix}-refresh-${code}`,
      expires_in: 3600,
      scope: answer.scope,
      id_token: idToken(answer.email),
    });
  }

  private access(prefix: string): string {
    this.issued += 1;
    const token = `${prefix}-access-${this.issued}`;
    this.validAccess.add(token);
    return token;
  }

  reset(): void {
    this.google.clear();
    this.validAccess.clear();
    this.revokedRefresh.clear();
    this.revokedAtGoogle.length = 0;
    this.verifiers.length = 0;
    this.codes.clear();
  }
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

let t: TestApp;
const fake = new FakeGoogle();
let sync: CalendarSyncService;
let producer: CalendarProducer;
let app: ConfigType<typeof appConfig>;
let calendars: ConfigType<typeof calendarConfig>;
const queued = { sessions: [] as string[], backfills: [] as string[] };

interface Person {
  readonly id: string;
  readonly email: string;
  readonly token: string;
}

function call(
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  token?: string,
  body?: Record<string, unknown>,
  cookie?: string,
): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method,
    url: `${API}${path}`,
    headers: {
      origin: WEBAPP_ORIGIN,
      'x-request-id': `e2e-${Math.random().toString(36).slice(2, 10)}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(cookie ? { cookie } : {}),
    },
    ...(body === undefined ? {} : { payload: body }),
  });
}
const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;
const errorOf = (response: LightMyRequestResponse) =>
  response.json<{ error: { code: string } }>().error;

async function candidate(firstName: string, lastName: string, timezone?: string): Promise<Person> {
  const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`;
  const user = await t.prisma.user.create({
    data: {
      email,
      firstName,
      lastName,
      emailVerifiedAt: new Date(),
      ...(timezone
        ? {
            onboarding: {
              create: {
                answers: {
                  location: { countries: ['GB'], homeCountry: 'GB', regionId: 'london', timezone },
                },
                completedSteps: [],
                answeredSteps: [],
              },
            },
          }
        : {}),
    },
  });
  const issued = await t.app
    .get(CandidateSessionService)
    .start(
      user,
      { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null },
      { persistent: true },
    );
  return { id: user.id, email, token: issued.view.accessToken };
}

async function confirmedSession(organiser: Person, invitee: Person, inHours = 48) {
  const startsAt = new Date(Date.now() + inHours * 3_600_000);
  return t.prisma.studySession.create({
    data: {
      organiserId: organiser.id,
      title: 'Pharmacology practice',
      subject: 'Pharmacology',
      examId: 'gb-final-frca',
      status: 'CONFIRMED',
      startsAt,
      endsAt: new Date(startsAt.getTime() + 3_600_000),
      minutes: 60,
      message: 'Private note: bring the receptor tables',
      participants: {
        create: [
          { userId: organiser.id, role: 'ORGANISER', response: 'ACCEPTED' },
          { userId: invitee.id, role: 'INVITEE', response: 'ACCEPTED' },
        ],
      },
    },
  });
}

/** Connect through the API and the provider's redirect, as the browser does. */
async function connect(
  person: Person,
  code: string,
  answer: { scope: string; email: string } | null,
) {
  if (answer) fake.codes.set(code, answer);
  const started = await call('POST', '/calendar/google/connect', person.token, {});
  expect(started.statusCode).toBe(200);
  const { authorizeUrl } = data<{ authorizeUrl: string }>(started);
  const cookie = started.cookies.find((item) => item.name === COOKIE);
  const authorize = new URL(authorizeUrl);
  const state = authorize.searchParams.get('state') ?? '';
  const callbackUrl = (extra: Record<string, string>) =>
    `/calendar/google/callback?${new URLSearchParams({ state, ...extra }).toString()}`;
  const back = await call(
    'GET',
    callbackUrl({ code }),
    undefined,
    undefined,
    `${COOKIE}=${cookie?.value}`,
  );
  return { started, cookie, authorize, state, back, callbackUrl };
}

const runQueued = async () => {
  const sessions = queued.sessions.splice(0);
  for (const id of new Set(sessions)) await sync.syncSession(id);
};

beforeAll(async () => {
  t = await createTestApp();
  const http = t.app.get(CalendarHttp, { strict: false });
  jest.spyOn(http, 'request').mockImplementation((url, init) => fake.handle(url, init));
  sync = t.app.get(CalendarSyncService, { strict: false });
  producer = t.app.get(CalendarProducer, { strict: false });
  jest.spyOn(producer, 'sessionChanged').mockImplementation((id) => {
    queued.sessions.push(id);
    return Promise.resolve(true);
  });
  jest.spyOn(producer, 'backfill').mockImplementation((id) => {
    queued.backfills.push(id);
    return Promise.resolve(true);
  });
  app = t.app.get(appConfig.KEY);
  calendars = t.app.get(calendarConfig.KEY);
}, 60_000);

afterAll(async () => {
  await t.app.close();
});

beforeEach(async () => {
  await resetState(t);
  fake.reset();
  queued.sessions.length = 0;
  queued.backfills.length = 0;
  calendars.google.clientId = 'e2e-google-calendar';
});

describe('Calendars › connect, sync and disconnect', () => {
  it('connects Google, adds upcoming sessions, follows a move and a cancellation, and disconnects', async () => {
    const amara = await candidate('Amara', 'Okafor', 'Europe/London');
    const daniel = await candidate('Daniel', 'Ubani');
    const session = await confirmedSession(amara, daniel);

    const before = data<{ provider: string; available: boolean; status: string }[]>(
      await call('GET', '/calendar/connections', amara.token),
    );
    expect(before).toEqual([
      expect.objectContaining({ provider: 'google', available: true, status: 'not_connected' }),
    ]);

    const { cookie, authorize, back, callbackUrl } = await connect(amara, 'good', {
      scope: GOOGLE_SCOPE,
      email: 'amara.okafor@gmail.com',
    });
    // Only write access, PKCE, and a cookie only the callback path sees.
    expect(authorize.origin + authorize.pathname).toBe(
      'https://accounts.google.com/o/oauth2/v2/auth',
    );
    expect(authorize.searchParams.get('scope')).toBe(GOOGLE_SCOPE);
    expect(authorize.searchParams.get('redirect_uri')).toBe(
      `${app.publicUrl.replace(/\/+$/, '')}/api/v1/calendar/google/callback`,
    );
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/api/v1/calendar' });
    expect(fake.verifiers).toHaveLength(1);
    expect(codeChallenge(fake.verifiers[0] ?? '')).toBe(
      authorize.searchParams.get('code_challenge'),
    );

    expect(back.statusCode).toBe(302);
    expect(back.headers.location).toBe(
      `${app.webappUrl.replace(/\/+$/, '')}/settings/connected-accounts?calendar=google&status=connected`,
    );
    const stored = await t.prisma.calendarConnection.findFirstOrThrow({
      where: { userId: amara.id },
    });
    expect(stored.accessToken).not.toContain('g-access');
    expect(stored.refreshToken).not.toContain('g-refresh');
    expect(queued.backfills).toEqual([stored.id]);

    // The state works once.
    const replay = await call(
      'GET',
      callbackUrl({ code: 'good' }),
      undefined,
      undefined,
      `${COOKIE}=${cookie?.value}`,
    );
    expect(replay.headers.location).toContain('status=error&reason=expired');

    // Backfill: the upcoming session, in Amara's time zone, without the private message.
    expect(await sync.backfill(stored.id)).toBe(1);
    expect(fake.google.size).toBe(1);
    const [event] = [...fake.google.values()];
    expect(event?.body).toMatchObject({
      summary: 'StudiPod session with Daniel Ubani',
      start: { dateTime: session.startsAt.toISOString(), timeZone: 'Europe/London' },
    });
    expect(String(event?.body.description)).toContain(`/sessions/${session.id}`);
    expect(String(event?.body.description)).not.toContain('Private note');
    const listed = data<{ status: string; accountEmail: string; lastSyncedAt: string | null }[]>(
      await call('GET', '/calendar/connections', amara.token),
    );
    expect(listed[0]).toMatchObject({
      status: 'connected',
      accountEmail: 'amara.okafor@gmail.com',
    });
    expect(listed[0]?.lastSyncedAt).not.toBeNull();
    // Running it again changes nothing.
    expect(await sync.backfill(stored.id)).toBe(0);

    // Daniel suggests a new time and Amara accepts: the event moves.
    const newStart = new Date(session.startsAt.getTime() + 86_400_000);
    expect(
      (
        await call('POST', `/sessions/${session.id}/new-time`, daniel.token, {
          startsAt: newStart.toISOString(),
        })
      ).statusCode,
    ).toBe(200);
    expect((await call('POST', `/sessions/${session.id}/accept`, amara.token, {})).statusCode).toBe(
      200,
    );
    expect(queued.sessions).toContain(session.id);
    await runQueued();
    expect(fake.google.size).toBe(1);
    expect([...fake.google.values()][0]?.body).toMatchObject({
      start: { dateTime: newStart.toISOString() },
    });

    // Amara cancels: the event is removed.
    expect(
      (await call('POST', `/sessions/${session.id}/cancel`, amara.token, { reason: 'unwell' }))
        .statusCode,
    ).toBe(200);
    await runQueued();
    expect(fake.google.size).toBe(0);
    expect(await t.prisma.calendarEvent.count()).toBe(0);

    // A new session is added; disconnecting (remove events by default) takes it out again.
    const another = await confirmedSession(daniel, amara, 72);
    await sync.syncSession(another.id);
    expect(fake.google.size).toBe(1);
    const off = await call('DELETE', '/calendar/google', amara.token);
    expect(off.statusCode).toBe(200);
    expect(data<{ status: string }>(off).status).toBe('not_connected');
    expect(fake.google.size).toBe(0);
    expect(fake.revokedAtGoogle).toEqual(['g-refresh-good']);
    expect(await t.prisma.calendarConnection.count()).toBe(0);
    // Again: nothing to do.
    expect((await call('DELETE', '/calendar/google', amara.token)).statusCode).toBe(200);
  });

  it('stops cleanly when access is removed, reconnects, and can keep the events on disconnect', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const daniel = await candidate('Daniel', 'Ubani');
    const session = await confirmedSession(amara, daniel);
    const { back } = await connect(daniel, 'first', {
      scope: GOOGLE_SCOPE,
      email: 'daniel.ubani@gmail.com',
    });
    expect(back.headers.location).toContain('calendar=google&status=connected');
    const connection = await t.prisma.calendarConnection.findFirstOrThrow();
    await sync.backfill(connection.id);
    expect([...fake.google.values()][0]?.body).toMatchObject({
      summary: 'StudiPod session with Amara Okafor',
      start: { timeZone: 'UTC' },
    });

    // Access removed at Google: the next write breaks the connection, once.
    fake.validAccess.clear();
    fake.revokedRefresh.add('g-refresh-first');
    await t.prisma.studySession.update({ where: { id: session.id }, data: { title: 'Renamed' } });
    await sync.syncSession(session.id);
    await sync.syncSession(session.id);
    const broken = data<{ status: string; problem: string | null }[]>(
      await call('GET', '/calendar/connections', daniel.token),
    )[0];
    expect(broken).toMatchObject({ status: 'broken', problem: 'revoked' });
    expect(
      await t.prisma.notification.count({
        where: { userId: daniel.id, type: 'calendar.sync-stopped' },
      }),
    ).toBe(1);
    for (let tries = 0; tries < 100 && t.email.to(daniel.email).length === 0; tries += 1) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    expect(t.email.to(daniel.email).map((message) => message.subject)).toEqual([
      'Your sessions are no longer going to Google Calendar',
    ]);

    // A broken calendar can be connected again; the session is written again.
    const again = await connect(daniel, 'again', {
      scope: GOOGLE_SCOPE,
      email: 'daniel.ubani@gmail.com',
    });
    expect(again.back.headers.location).toContain('status=connected');
    await sync.syncSession(session.id);
    expect(
      data<{ status: string }[]>(await call('GET', '/calendar/connections', daniel.token))[0]
        ?.status,
    ).toBe('connected');
    const kept = fake.google.size;
    expect(kept).toBeGreaterThan(0);

    // Disconnect but keep the sessions in the calendar.
    const off = await call('DELETE', '/calendar/google?removeEvents=false', daniel.token);
    expect(off.statusCode).toBe(200);
    expect(fake.google.size).toBe(kept);
    expect(fake.revokedAtGoogle).toEqual(['g-refresh-again']);
    expect(await t.prisma.calendarEvent.count()).toBe(0);
  });

  it('removes events of a session deleted outright, through the hourly sweep', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const daniel = await candidate('Daniel', 'Ubani');
    const session = await confirmedSession(amara, daniel);
    await connect(daniel, 'good', { scope: GOOGLE_SCOPE, email: 'daniel@gmail.com' });
    await sync.backfill((await t.prisma.calendarConnection.findFirstOrThrow()).id);
    expect(fake.google.size).toBe(1);
    await t.prisma.studySession.delete({ where: { id: session.id } });
    expect(await sync.sweep()).toBe(1);
    await runQueued();
    expect(fake.google.size).toBe(0);
  });
});

describe('Calendars › refused and unavailable', () => {
  it('sends the reason back to the webapp when the connect doesn’t finish', async () => {
    const amara = await candidate('Amara', 'Okafor');
    // They said no at Google.
    const denied = await connect(amara, 'unused', null);
    const deniedAgain = await call('POST', '/calendar/google/connect', amara.token, {
      returnTo: 'calendar',
    });
    const state =
      new URL(data<{ authorizeUrl: string }>(deniedAgain).authorizeUrl).searchParams.get('state') ??
      '';
    const cookie = deniedAgain.cookies.find((item) => item.name === COOKIE)?.value;
    const refused = await call(
      'GET',
      `/calendar/google/callback?state=${state}&error=access_denied`,
      undefined,
      undefined,
      `${COOKIE}=${cookie}`,
    );
    expect(refused.headers.location).toBe(
      `${app.webappUrl.replace(/\/+$/, '')}/calendar/sync?calendar=google&status=error&reason=denied`,
    );
    // An unknown code: failed.
    expect(denied.back.headers.location).toContain('reason=failed');

    // Another browser (no cookie, or a different one): expired, and nothing is saved.
    fake.codes.set('good', { scope: GOOGLE_SCOPE, email: 'a@gmail.com' });
    const started = await call('POST', '/calendar/google/connect', amara.token, {});
    const otherState = new URL(
      data<{ authorizeUrl: string }>(started).authorizeUrl,
    ).searchParams.get('state');
    const elsewhere = await call(
      'GET',
      `/calendar/google/callback?state=${otherState}&code=good`,
      undefined,
      undefined,
      `${COOKIE}=someone-elses`,
    );
    expect(elsewhere.headers.location).toContain('reason=expired');

    // The calendar permission left unticked: permission, and nothing is saved.
    const noScope = await connect(amara, 'no-scope', {
      scope: 'openid email',
      email: 'a@gmail.com',
    });
    expect(noScope.back.headers.location).toContain('reason=permission');
    expect(await t.prisma.calendarConnection.count()).toBe(0);
  });

  it('refuses a second connect while connected', async () => {
    const amara = await candidate('Amara', 'Okafor');
    await connect(amara, 'good', { scope: GOOGLE_SCOPE, email: 'a@gmail.com' });
    const again = await call('POST', '/calendar/google/connect', amara.token, {});
    expect(again.statusCode).toBe(409);
    expect(errorOf(again).code).toBe('CALENDAR_ALREADY_CONNECTED');
  });

  it('reports Google Calendar without OAuth settings as not available', async () => {
    const amara = await candidate('Amara', 'Okafor');
    calendars.google.clientId = '';
    const list = data<{ provider: string; available: boolean }[]>(
      await call('GET', '/calendar/connections', amara.token),
    );
    expect(list.map((item) => [item.provider, item.available])).toEqual([['google', false]]);
    const refused = await call('POST', '/calendar/google/connect', amara.token, {});
    expect(refused.statusCode).toBe(503);
    expect(errorOf(refused).code).toBe('CALENDAR_UNAVAILABLE');
  });

  it('needs the candidate token and a trusted origin, and knows only Google', async () => {
    const amara = await candidate('Amara', 'Okafor');
    expect((await call('GET', '/calendar/connections')).statusCode).toBe(401);
    const untrusted = await t.app.inject({
      method: 'POST',
      url: `${API}/calendar/google/connect`,
      headers: { authorization: `Bearer ${amara.token}`, origin: 'https://evil.example' },
      payload: {},
    });
    expect(untrusted.statusCode).toBe(403);
    expect((await call('POST', '/calendar/yahoo/connect', amara.token, {})).statusCode).toBe(404);
  });
});
