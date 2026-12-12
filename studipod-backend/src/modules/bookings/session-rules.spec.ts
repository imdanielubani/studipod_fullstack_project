import { DEFAULT_BOOKING_SETTINGS } from './bookings.constants';
import {
  canDispute,
  countStrikes,
  endOf,
  isLateCancellation,
  joinOpensAt,
  noShowWindow,
  phaseOf,
  proposalExpiry,
  reliabilitySince,
  sweptStatus,
  weeklyUsage,
} from './session-rules';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const now = new Date('2026-12-12T12:00:00.000Z');
const at = (offsetMs: number) => new Date(now.getTime() + offsetMs);
const settings = DEFAULT_BOOKING_SETTINGS;

describe('phaseOf', () => {
  it('follows the clock for confirmed sessions', () => {
    expect(phaseOf('CONFIRMED', at(HOUR), at(2 * HOUR), now)).toBe('upcoming');
    expect(phaseOf('CONFIRMED', at(-HOUR), at(HOUR), now)).toBe('inProgress');
    expect(phaseOf('CONFIRMED', at(-2 * HOUR), at(-HOUR), now)).toBe('past');
  });

  it('treats proposals as upcoming and finished sessions as past', () => {
    expect(phaseOf('PROPOSED', at(-HOUR), at(HOUR), now)).toBe('upcoming');
    for (const status of ['COMPLETED', 'CANCELLED', 'DECLINED', 'EXPIRED', 'NO_SHOW']) {
      expect(phaseOf(status, at(HOUR), at(2 * HOUR), now)).toBe('past');
    }
  });
});

describe('sweptStatus', () => {
  it('lapses proposals past their expiry', () => {
    expect(sweptStatus({ status: 'PROPOSED', expiresAt: at(-1), endsAt: at(DAY) }, now)).toBe(
      'EXPIRED',
    );
    expect(sweptStatus({ status: 'PROPOSED', expiresAt: at(1), endsAt: at(DAY) }, now)).toBeNull();
  });

  it('completes confirmed sessions past their end', () => {
    expect(sweptStatus({ status: 'CONFIRMED', expiresAt: null, endsAt: now }, now)).toBe(
      'COMPLETED',
    );
    expect(sweptStatus({ status: 'CONFIRMED', expiresAt: null, endsAt: at(1) }, now)).toBeNull();
  });

  it('leaves everything else alone', () => {
    expect(
      sweptStatus({ status: 'CANCELLED', expiresAt: at(-DAY), endsAt: at(-DAY) }, now),
    ).toBeNull();
  });
});

describe('late cancellations', () => {
  it('counts from the late window before the start', () => {
    expect(isLateCancellation(at(2 * HOUR), now, 2)).toBe(true);
    expect(isLateCancellation(at(2 * HOUR + MINUTE), now, 2)).toBe(false);
    expect(isLateCancellation(at(-MINUTE), now, 2)).toBe(true);
  });

  it('is never late with a zero-hour window before the start', () => {
    expect(isLateCancellation(at(MINUTE), now, 0)).toBe(false);
  });
});

describe('joining and no-shows', () => {
  it('opens joining before the start', () => {
    expect(joinOpensAt(at(HOUR), settings)).toEqual(at(HOUR - 10 * MINUTE));
  });

  it('allows marking a no-show from the delay until a day after the end', () => {
    const startsAt = at(-5 * MINUTE);
    const endsAt = endOf(startsAt, 60);
    expect(noShowWindow(startsAt, endsAt, now, settings)).toBe('too_early');
    expect(noShowWindow(startsAt, endsAt, at(5 * MINUTE), settings)).toBe('open');
    expect(noShowWindow(startsAt, endsAt, new Date(endsAt.getTime() + DAY), settings)).toBe('open');
    expect(noShowWindow(startsAt, endsAt, new Date(endsAt.getTime() + DAY + 1), settings)).toBe(
      'closed',
    );
  });

  it('allows disputes for 7 days', () => {
    expect(canDispute(at(-7 * DAY), now)).toBe(true);
    expect(canDispute(at(-7 * DAY - 1), now)).toBe(false);
  });
});

describe('countStrikes', () => {
  const seat = (
    changes: Partial<
      Record<'lateCancellationAt' | 'lateClearedAt' | 'noShowAt' | 'noShowReversedAt', Date>
    >,
  ) => ({
    lateCancellationAt: null,
    lateClearedAt: null,
    noShowAt: null,
    noShowReversedAt: null,
    ...changes,
  });

  it('counts late cancellations and no-shows that stand', () => {
    const result = countStrikes(
      [
        seat({ lateCancellationAt: at(-DAY) }),
        seat({ noShowAt: at(-2 * DAY) }),
        seat({ lateCancellationAt: at(-HOUR), lateClearedAt: at(-MINUTE) }),
        seat({ noShowAt: at(-HOUR), noShowReversedAt: at(-MINUTE) }),
      ],
      null,
    );
    expect(result).toEqual({
      lateCancellations: 1,
      noShows: 1,
      strikes: 2,
      lastStrikeAt: at(-DAY),
    });
  });

  it('counts only inside the reliability window', () => {
    const since = reliabilitySince(settings, now);
    expect(since).toEqual(at(-30 * DAY));
    const result = countStrikes(
      [seat({ lateCancellationAt: at(-31 * DAY) }), seat({ noShowAt: at(-29 * DAY) })],
      since,
    );
    expect(result.strikes).toBe(1);
    expect(result.noShows).toBe(1);
  });

  it('has no last strike without strikes', () => {
    expect(countStrikes([], null).lastStrikeAt).toBeNull();
  });
});

describe('weeklyUsage', () => {
  it('counts proposals in the last 7 days and resets when the oldest drops out', () => {
    const usage = weeklyUsage([at(-8 * DAY), at(-3 * DAY), at(-DAY)], 10, now);
    expect(usage).toEqual({ used: 2, limit: 10, resetsAt: at(4 * DAY).toISOString() });
  });

  it('resets a week from now when nothing was proposed', () => {
    expect(weeklyUsage([], 10, now)).toEqual({
      used: 0,
      limit: 10,
      resetsAt: at(7 * DAY).toISOString(),
    });
  });
});

describe('proposalExpiry', () => {
  it('lapses booked proposals after the expiry days, never after the start', () => {
    expect(proposalExpiry('booked', at(30 * DAY), settings, now)).toEqual(at(7 * DAY));
    expect(proposalExpiry('booked', at(DAY), settings, now)).toEqual(at(DAY));
  });

  it('lapses Practise now invitations after the seconds set', () => {
    expect(proposalExpiry('instant', now, settings, now)).toEqual(at(120_000));
  });
});
