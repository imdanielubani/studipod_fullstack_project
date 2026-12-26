import { afterEach, describe, expect, it, vi } from 'vitest';

import { createUnavailableSessionsApi, DEFAULT_BOOKING_RULES } from '@/features/sessions/api';
import {
  createHttpSessionsApi,
  freeTimesSearch,
  overviewSchema,
} from '@/features/sessions/api/http-sessions-api';
import { createMockSessionsApi } from '../../../support/mocks/sessions/mock-sessions-api';
import { problemOf } from '@/features/sessions/hooks/use-sessions';
import { isApiError } from '@/lib/api/api-error';

import { apiSession } from './session-fixtures';

const BASE = 'http://api.test/api/v1';

const OVERVIEW = {
  upcoming: [apiSession()],
  incoming: [],
  sent: [],
  history: [],
  settings: DEFAULT_BOOKING_RULES,
  weekly: { used: 3, limit: 10, resetsAt: '2026-12-14T00:00:00.000Z' },
};

function serve(status: number, body: unknown) {
  const fetch = vi.fn(() =>
    Promise.resolve(new Response(body === undefined ? null : JSON.stringify(body), { status })),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

const call = (fetch: ReturnType<typeof serve>, index = 0) =>
  fetch.mock.calls[index] as unknown as [string, RequestInit];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('sessions contract', () => {
  it('reads the overview with its booking rules and weekly allowance', () => {
    const parsed = overviewSchema.parse(OVERVIEW);
    expect(parsed.settings.sessionLengths).toEqual([30, 45, 60, 90]);
    expect(parsed.weekly.limit).toBe(10);
    expect(parsed.upcoming[0]?.participants[0]?.fullName).toBe('Sarah Kingsley');
  });

  it('rejects a session with an unknown status', () => {
    const bad = { ...OVERVIEW, upcoming: [{ ...apiSession(), status: 'paused' }] };
    expect(overviewSchema.safeParse(bad).success).toBe(false);
  });

  it('asks for free times with everyone comma-separated', () => {
    const params = new URLSearchParams(
      freeTimesSearch({ with: ['a', 'b'], minutes: 60, days: 14 }),
    );
    expect(params.get('with')).toBe('a,b');
    expect(params.get('minutes')).toBe('60');
    expect(params.get('days')).toBe('14');
    expect(params.has('from')).toBe(false);
  });
});

describe('createHttpSessionsApi', () => {
  it('loads GET /sessions', async () => {
    const fetch = serve(200, { data: OVERVIEW });
    const overview = await createHttpSessionsApi(BASE).overview();
    expect(overview.upcoming).toHaveLength(1);
    expect(call(fetch)[0]).toBe(`${BASE}/sessions`);
  });

  it('cancels with the reason and message', async () => {
    const fetch = serve(200, { data: apiSession({ status: 'cancelled' }) });
    await createHttpSessionsApi(BASE).cancel('s1', { reason: 'unwell', message: 'Sorry' });
    const [url, init] = call(fetch);
    expect(url).toBe(`${BASE}/sessions/s1/cancel`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ reason: 'unwell', message: 'Sorry' });
  });

  it('withdraws with DELETE and disputes with an optional message', async () => {
    const fetch = serve(204, undefined);
    const api = createHttpSessionsApi(BASE);
    await api.withdraw('s2');
    expect(call(fetch)[0]).toBe(`${BASE}/sessions/s2/request`);
    expect(call(fetch)[1].method).toBe('DELETE');

    const disputed = serve(200, {
      data: apiSession({ status: 'noShow', dispute: { status: 'open' } }),
    });
    const result = await api.dispute('s3');
    expect(result.dispute?.status).toBe('open');
    expect(call(disputed)[0]).toBe(`${BASE}/sessions/s3/dispute`);
    expect(JSON.parse(String(call(disputed)[1].body))).toEqual({});
  });

  it('explains the weekly limit and a booking restriction with their dates', async () => {
    serve(429, {
      error: {
        code: 'sessions.weekly_limit',
        message: 'Weekly limit reached.',
        meta: { resetsAt: '2026-12-14T00:00:00.000Z' },
      },
    });
    const limit = await createHttpSessionsApi(BASE)
      .create({
        title: 'Pharmacology',
        examId: 'final-frca',
        subject: 'Pharmacology',
        kind: 'booked',
        visibility: 'private',
        startsAt: '2026-12-15T09:00:00.000Z',
        minutes: 60,
        inviteeIds: ['p-sarah'],
      })
      .catch((caught: unknown) => caught);
    expect(isApiError(limit) && limit.code).toBe('sessions.weekly_limit');
    expect(problemOf(limit)).toEqual({ kind: 'weeklyLimit', resetsAt: '2026-12-14T00:00:00.000Z' });

    serve(403, {
      error: {
        code: 'sessions.restricted',
        message: 'Booking is paused.',
        meta: { until: '2026-12-20T00:00:00.000Z' },
      },
    });
    const restricted = await createHttpSessionsApi(BASE)
      .accept('s1')
      .catch((caught: unknown) => caught);
    expect(problemOf(restricted)).toEqual({
      kind: 'restricted',
      until: '2026-12-20T00:00:00.000Z',
    });
  });

  it('reports a build without an API as unavailable', async () => {
    const error = await createUnavailableSessionsApi()
      .overview()
      .catch((caught: unknown) => caught);
    expect(isApiError(error) && error.status).toBe(503);
  });
});

describe('createMockSessionsApi', () => {
  const at = new Date('2026-12-12T10:00:00.000Z');
  const mock = () => createMockSessionsApi(() => at);

  it('seeds sessions around today, with a no-show against you to dispute', async () => {
    const overview = await mock().overview();
    expect(overview.upcoming.length).toBeGreaterThan(0);
    expect(overview.incoming.length).toBeGreaterThan(0);
    const againstYou = overview.history.find(
      (entry) => entry.status === 'noShow' && entry.participants.every((p) => p.noShowAt === null),
    );
    expect(againstYou).toBeDefined();
    expect(overview.weekly).toMatchObject({ used: 3, limit: 10 });
  });

  it('takes one dispute per no-show', async () => {
    const api = mock();
    const overview = await api.overview();
    const againstYou = overview.history.find(
      (entry) => entry.status === 'noShow' && entry.participants.every((p) => p.noShowAt === null),
    );
    const id = againstYou?.id ?? '';
    expect((await api.dispute(id, 'I was there')).dispute?.status).toBe('open');
    const again = await api.dispute(id).catch((caught: unknown) => caught);
    expect(problemOf(again).kind).toBe('alreadyDisputed');
  });

  it('stops at the weekly limit', async () => {
    const api = mock();
    const [slot] = await api.freeTimes({ with: ['sarah'], minutes: 60 });
    const input = {
      title: 'Pharmacology',
      examId: 'final-frca',
      subject: 'Pharmacology',
      kind: 'booked' as const,
      visibility: 'private' as const,
      startsAt: slot?.startsAt ?? '',
      minutes: 60,
      inviteeIds: ['sarah'],
    };
    for (let index = 0; index < 7; index += 1) await api.create(input);
    const error = await api.create(input).catch((caught: unknown) => caught);
    expect(problemOf(error).kind).toBe('weeklyLimit');
  });

  it('only marks a no-show once the session has been running a while', async () => {
    const api = mock();
    const overview = await api.overview();
    const later = overview.upcoming.find((entry) => Date.parse(entry.startsAt) > at.getTime());
    const error = await api
      .markNoShow(later?.id ?? '', later?.participants[0]?.id ?? '')
      .catch((caught: unknown) => caught);
    expect(problemOf(error).kind).toBe('tooEarly');
  });
});
