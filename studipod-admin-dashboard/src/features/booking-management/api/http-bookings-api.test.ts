import { describe, expect, it, vi } from 'vitest';

import type { HttpClient } from '@/services/http/http-client';

import { NO_SESSION_FILTERS } from './contract';
import { createHttpBookingsApi } from './http-bookings-api';
import { DEFAULT_SETTINGS } from '@tests/fixtures/booking-management/mock-bookings-api';

const person = { id: 'usr_1', fullName: 'Sarah Okafor', email: 'sarah@example.com' };
const session = {
  id: 'ses_1',
  title: 'Mock OSCE',
  subject: 'Airway',
  exam: { id: 'final-frca', name: 'Final FRCA' },
  kind: 'booked',
  visibility: 'private',
  status: 'confirmed',
  phase: 'upcoming',
  startsAt: '2026-12-14T19:00:00.000Z',
  endsAt: '2026-12-14T20:00:00.000Z',
  minutes: 60,
  organiser: person,
  participants: [
    {
      ...person,
      role: 'organiser',
      response: 'accepted',
      noShowAt: null,
      noShowMarkedBy: null,
      noShowReversedAt: null,
    },
  ],
  maxPeople: 10,
  createdAt: '2026-12-10T09:00:00.000Z',
  expiresAt: null,
  pendingTime: null,
  cancellation: null,
  hasOpenDispute: false,
};

function setup(response: unknown = undefined) {
  const request = vi.fn().mockResolvedValue(response);
  const api = createHttpBookingsApi({ request } as unknown as HttpClient);
  return { api, request };
}

describe('createHttpBookingsApi', () => {
  it('lists sessions with only the filters that are set', async () => {
    const { api, request } = setup({ items: [], total: 0, page: 2, pageSize: 20 });
    await api.listSessions({
      tab: 'history',
      filters: { ...NO_SESSION_FILTERS, status: 'noShow', minutes: 60 },
      search: '  sarah ',
      page: 2,
    });
    const [path, options] = request.mock.calls[0]!;
    expect(path).toBe(
      'admin/bookings/sessions?tab=history&status=noShow&minutes=60&q=sarah&page=2&pageSize=20',
    );
    expect(options).toMatchObject({ method: 'GET', authenticated: true });
  });

  it('sends the custom range only for a custom period', async () => {
    const { api, request } = setup();
    await api.getSummary({ period: '7d', from: '2026-12-01', to: '2026-12-02' }).catch(() => null);
    await api
      .getSummary({ period: 'custom', from: '2026-12-01', to: '2026-12-02' })
      .catch(() => null);
    expect(request.mock.calls.map(([path]) => path)).toEqual([
      'admin/bookings/summary?period=7d',
      'admin/bookings/summary?period=custom&from=2026-12-01&to=2026-12-02',
    ]);
  });

  it('posts admin actions with the note', async () => {
    const { api, request } = setup();
    await api.cancelSession('ses 1', 'Reported').catch(() => null);
    await api.reverseNoShow('ses_1', 'usr_1', 'Room log').catch(() => null);
    await api.clearLateCancellation('ses_1', 'usr_1', 'Emergency').catch(() => null);
    expect(
      request.mock.calls.map(([path, options]) => [path, options.method, options.body]),
    ).toEqual([
      ['admin/bookings/sessions/ses%201/cancel', 'POST', { note: 'Reported' }],
      [
        'admin/bookings/sessions/ses_1/participants/usr_1/reverse-no-show',
        'POST',
        { note: 'Room log' },
      ],
      [
        'admin/bookings/sessions/ses_1/participants/usr_1/clear-late-cancellation',
        'POST',
        { note: 'Emergency' },
      ],
    ]);
  });

  it('restricts and lifts without expecting a body back', async () => {
    const { api, request } = setup();
    await expect(
      api.restrict({ userId: 'usr_1', days: 14, note: 'Strikes' }),
    ).resolves.toBeUndefined();
    await expect(api.liftRestriction('usr_1')).resolves.toBeUndefined();
    expect(request.mock.calls[0]).toEqual([
      'admin/bookings/restrictions',
      { method: 'POST', authenticated: true, body: { userId: 'usr_1', days: 14, note: 'Strikes' } },
    ]);
    expect(request.mock.calls[1]?.[0]).toBe('admin/bookings/restrictions/usr_1');
    expect(request.mock.calls[1]?.[1]).toMatchObject({ method: 'DELETE' });
    expect(request.mock.calls[0]?.[1]).not.toHaveProperty('schema');
  });

  it('wraps saved settings in a settings object', async () => {
    const { api, request } = setup();
    await api.saveSettings(DEFAULT_SETTINGS).catch(() => null);
    expect(request.mock.calls[0]?.[0]).toBe('admin/bookings/settings');
    expect(request.mock.calls[0]?.[1]).toMatchObject({
      method: 'PUT',
      body: { settings: DEFAULT_SETTINGS },
    });
  });

  it('pages disputes and reliability with the problems page size', async () => {
    const { api, request } = setup();
    await api.listDisputes({ status: 'resolved', page: 3 }).catch(() => null);
    await api.listReliability(2).catch(() => null);
    expect(request.mock.calls.map(([path]) => path)).toEqual([
      'admin/bookings/problems/disputes?status=resolved&page=3&pageSize=20',
      'admin/bookings/problems/reliability?page=2&pageSize=20',
    ]);
  });
});

describe('bookings response schemas', () => {
  it('parses a session page and fills a missing avatar with null', async () => {
    const { sessionPageSchema } = await import('./contract');
    const parsed = sessionPageSchema.parse({ items: [session], total: 1, page: 1, pageSize: 20 });
    expect(parsed.items[0]?.organiser.avatarUrl).toBeNull();
  });

  it('accepts an updatedBy with a name or a fullName', async () => {
    const { settingsResponseSchema } = await import('./contract');
    const base = { settings: DEFAULT_SETTINGS, defaults: DEFAULT_SETTINGS, updatedAt: null };
    expect(
      settingsResponseSchema.parse({ ...base, updatedBy: { id: 'adm_1', name: 'Daniel Ubani' } })
        .updatedBy?.fullName,
    ).toBe('Daniel Ubani');
    expect(
      settingsResponseSchema.parse({
        ...base,
        updatedBy: { id: 'adm_1', fullName: 'Daniel Ubani' },
      }).updatedBy?.fullName,
    ).toBe('Daniel Ubani');
  });

  const detail = { ...session, timeline: [], reschedules: [], dispute: null };
  const feedback = {
    id: 'fbk_1',
    author: { ...person, email: 's***@example.com' },
    rating: 4,
    tags: ['wellPrepared', 'startedLate', 'somethingNew'],
    comment: 'Great session.\n\nWould book again.',
    studyAgain: true,
    reported: false,
    createdAt: '2026-12-14T20:15:00.000Z',
    updatedAt: '2026-12-14T20:15:00.000Z',
  };

  it('parses session feedback and leaves out tags it does not know', async () => {
    const { sessionDetailSchema } = await import('./contract');
    const parsed = sessionDetailSchema.parse({ ...detail, feedback: [feedback] });
    expect(parsed.feedback[0]).toMatchObject({
      rating: 4,
      tags: ['wellPrepared', 'startedLate'],
      comment: 'Great session.\n\nWould book again.',
      studyAgain: true,
      reported: false,
    });
    expect(parsed.feedback[0]?.author.avatarUrl).toBeNull();
  });

  it('reads an older session detail without feedback as none', async () => {
    const { sessionDetailSchema } = await import('./contract');
    expect(sessionDetailSchema.parse(detail).feedback).toEqual([]);
  });

  it('rejects a rating outside 1 to 5', async () => {
    const { sessionDetailSchema } = await import('./contract');
    expect(
      sessionDetailSchema.safeParse({ ...detail, feedback: [{ ...feedback, rating: 6 }] }).success,
    ).toBe(false);
  });

  it('fills feedback totals on older user sessions responses', async () => {
    const { userSessionsSchema } = await import('./contract');
    const totals = {
      completed: 3,
      cancelled: 0,
      noShows: 0,
      lateCancellations: 0,
      strikes: 0,
      minutesPractised: 180,
    };
    const older = userSessionsSchema.parse({ totals, restriction: null, recent: [] });
    expect(older.totals).toMatchObject({
      feedbackReceived: 0,
      averageRating: null,
      feedbackGiven: 0,
    });
    const newer = userSessionsSchema.parse({
      totals: { ...totals, feedbackReceived: 12, averageRating: 4.3, feedbackGiven: 5 },
      restriction: null,
      recent: [],
    });
    expect(newer.totals.averageRating).toBe(4.3);
  });

  it('rejects an unknown session status', async () => {
    const { sessionSchema } = await import('./contract');
    expect(sessionSchema.safeParse({ ...session, status: 'paused' }).success).toBe(false);
  });
});
