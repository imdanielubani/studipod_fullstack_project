import { describe, expect, it } from 'vitest';

import type { SessionsOverview } from '@/features/sessions/api';
import {
  mapOverview,
  partnerOf,
  toPast,
  toRequest,
  toTimeSlot,
  toUpcoming,
  zoned,
  type MapContext,
} from '@/features/sessions/lib/session-mapper';

import { apiSession, NOW, SARAH, TZ } from './session-fixtures';

const CTX: MapContext = { today: '2026-12-12', now: NOW, timeZone: TZ };
const session = apiSession;

describe('session mapper: dates and people', () => {
  it('formats an instant in the candidate time zone', () => {
    expect(zoned('2026-12-12T19:00:00.000Z', TZ)).toEqual({
      date: '2026-12-12',
      clock: '19:00',
      label: 'Sat 12 Dec',
    });
    // 23:30 UTC is already the next day in Lagos.
    expect(zoned('2026-12-12T23:30:00.000Z', 'Africa/Lagos')).toMatchObject({
      date: '2026-12-13',
      clock: '00:30',
    });
  });

  it('takes the organiser as the partner when you were invited', () => {
    const organiser = { ...SARAH, id: 'p-org', role: 'organiser' as const };
    expect(partnerOf(session({ myRole: 'invitee', participants: [SARAH, organiser] }))?.id).toBe(
      'p-org',
    );
  });

  it('turns a free time into a slot keyed by its start', () => {
    expect(
      toTimeSlot({ startsAt: '2026-12-14T09:00:00.000Z', endsAt: '2026-12-14T10:00:00.000Z' }, TZ),
    ).toEqual({
      id: '2026-12-14T09:00:00.000Z',
      date: 'Mon 14 Dec',
      start: '09:00',
      end: '10:00',
      startsAt: '2026-12-14T09:00:00.000Z',
    });
  });
});

describe('session mapper: upcoming', () => {
  it('maps a confirmed session for today with its timeline and live times', () => {
    const mapped = toUpcoming(session(), CTX);
    expect(mapped).toMatchObject({
      id: 's1',
      partnerId: 'p-sarah',
      status: 'confirmed',
      group: 'today',
      isToday: true,
      date: 'Sat 12 Dec',
      start: '19:00',
      end: '20:00',
      joinOpensAt: '18:50',
      live: { startsAt: '2026-12-12T19:00:00.000Z', isInstant: false },
    });
    expect(mapped?.timeline.map((step) => step.kind)).toEqual([
      'proposed',
      'confirmed',
      'inProgress',
      'completed',
    ]);
    expect(mapped?.timeline[1]).toEqual({
      kind: 'confirmed',
      by: 'partner',
      at: 'Thu 10 Dec, 8:22 PM',
    });
  });

  it('keeps times as 24-hour values but words the timeline in 12-hour time', () => {
    const mapped = toUpcoming(session(), CTX);
    // Values the calendar places and compares stay "HH:mm".
    expect(mapped).toMatchObject({ start: '19:00', end: '20:00', joinOpensAt: '18:50' });
    expect(mapped?.timeline.find((step) => step.kind === 'inProgress')).toEqual({
      kind: 'inProgress',
      startsAt: 'today at 7:00 PM',
    });
  });

  it('shows a proposal with its expiry and a new time you asked for as rescheduled', () => {
    const proposed = toUpcoming(
      session({ status: 'proposed', expiresAt: '2026-12-17T18:40:00.000Z', timeline: [] }),
      CTX,
    );
    expect(proposed).toMatchObject({ status: 'proposed', expires: 'Thu 17 Dec' });

    const moved = toUpcoming(
      session({
        pendingTime: {
          startsAt: '2026-12-15T09:00:00.000Z',
          endsAt: '2026-12-15T10:00:00.000Z',
          proposedBy: 'you',
        },
      }),
      CTX,
    );
    expect(moved).toMatchObject({
      status: 'rescheduled',
      proposedTime: { date: 'Tue 15 Dec', start: '09:00' },
    });
    expect(moved?.timeline.at(-1)).toEqual({ kind: 'partnerAnswers' });
  });

  it('gives a deadline later today as a time', () => {
    const today = toUpcoming(
      session({ status: 'proposed', kind: 'instant', expiresAt: '2026-12-12T10:02:00.000Z' }),
      CTX,
    );
    expect(today?.expires).toBe('today at 10:02 AM');
    expect(today?.live?.isInstant).toBe(true);
  });
});

describe('session mapper: requests', () => {
  it('maps a proposal waiting for you, with no "fits" line', () => {
    const request = toRequest(
      session({
        status: 'proposed',
        myRole: 'invitee',
        myResponse: 'pending',
        participants: [{ ...SARAH, role: 'organiser' }],
        expiresAt: '2026-12-17T18:40:00.000Z',
      }),
      CTX,
    );
    expect(request).toMatchObject({
      partnerId: 'p-sarah',
      date: 'Sat 12 Dec',
      start: '19:00',
      sent: 'Thu 10 Dec',
      expires: 'Thu 17 Dec',
      fit: '',
    });
  });

  it('shows a new time your partner suggested, with the time it replaces', () => {
    const request = toRequest(
      session({
        pendingTime: {
          startsAt: '2026-12-16T09:00:00.000Z',
          endsAt: '2026-12-16T10:00:00.000Z',
          proposedBy: 'partner',
        },
      }),
      CTX,
    );
    expect(request).toMatchObject({
      date: 'Wed 16 Dec',
      start: '09:00',
      replaces: { date: 'Sat 12 Dec', start: '19:00' },
    });
  });
});

describe('session mapper: history', () => {
  const past = {
    phase: 'past' as const,
    startsAt: '2026-12-10T19:00:00.000Z',
    endsAt: '2026-12-10T20:00:00.000Z',
  };

  it('maps each outcome and who it was', () => {
    expect(toPast(session({ ...past, status: 'completed' }), CTX)).toMatchObject({
      outcome: 'completed',
      minutes: 60,
    });
    expect(
      toPast(
        session({
          ...past,
          status: 'cancelled',
          cancellation: { by: 'partner', reason: 'unwell', isLate: false, at: past.startsAt },
        }),
        CTX,
      ),
    ).toMatchObject({ outcome: 'cancelled', by: 'partner', minutes: null });
    expect(
      toPast(session({ ...past, status: 'declined', myResponse: 'declined' }), CTX),
    ).toMatchObject({ outcome: 'declined', by: 'you' });
    expect(toPast(session({ ...past, status: 'expired' }), CTX)).toMatchObject({
      outcome: 'expired',
      by: 'partner',
    });
  });

  it('lets you dispute a recent no-show marked against you', () => {
    const againstYou = toPast(session({ ...past, status: 'noShow' }), CTX);
    expect(againstYou).toMatchObject({
      outcome: 'noShow',
      by: 'you',
      dispute: 'none',
      canDispute: true,
    });

    const disputed = toPast(
      session({ ...past, status: 'noShow', dispute: { status: 'open' } }),
      CTX,
    );
    expect(disputed).toMatchObject({ dispute: 'open', canDispute: false });

    const old = toPast(
      session({
        status: 'noShow',
        startsAt: '2026-11-20T19:00:00.000Z',
        endsAt: '2026-11-20T20:00:00.000Z',
      }),
      CTX,
    );
    expect(old?.canDispute).toBe(false);
  });

  it("doesn't offer a dispute when your partner was the no-show", () => {
    const partnerMissed = toPast(
      session({
        ...past,
        status: 'noShow',
        participants: [{ ...SARAH, noShowAt: '2026-12-10T19:10:00.000Z' }],
      }),
      CTX,
    );
    expect(partnerMissed).toMatchObject({ outcome: 'noShow', by: 'partner' });
    expect(partnerMissed?.dispute).toBeUndefined();
  });
});

describe('session mapper: overview', () => {
  it('lists your sent proposals in Upcoming and your suggestions in Requests, once each', () => {
    const confirmed = session({ id: 'a', startsAt: '2026-12-14T19:00:00.000Z' });
    const sent = session({ id: 'b', status: 'proposed', startsAt: '2026-12-13T19:00:00.000Z' });
    const suggested = session({
      id: 'c',
      status: 'proposed',
      myRole: 'invitee',
      participants: [{ ...SARAH, role: 'organiser' }],
      pendingTime: {
        startsAt: '2026-12-18T09:00:00.000Z',
        endsAt: '2026-12-18T10:00:00.000Z',
        proposedBy: 'you',
      },
    });
    const overview: SessionsOverview = {
      upcoming: [confirmed, confirmed],
      incoming: [],
      sent: [sent, suggested],
      history: [],
      settings: {} as SessionsOverview['settings'],
      weekly: { used: 1, limit: 10, resetsAt: '2026-12-14T00:00:00.000Z' },
    };
    const mapped = mapOverview(overview, CTX);
    expect(mapped.upcoming.map((entry) => entry.id)).toEqual(['b', 'a']);
    expect(mapped.requests.map((entry) => entry.id)).toEqual(['c']);
    expect(mapped.requests[0]?.suggested?.start).toBe('09:00');
    expect(mapped.people).toEqual([
      expect.objectContaining({ id: 'p-sarah', name: 'Sarah Kingsley', firstName: 'Sarah' }),
    ]);
  });
});
