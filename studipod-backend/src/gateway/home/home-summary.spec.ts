import { profileOf, weekTotals, type HomeSeat } from './home-summary';

const WEEK = {
  startsAt: new Date('2026-12-07T00:00:00.000Z'),
  endsAt: new Date('2026-12-14T00:00:00.000Z'),
  timeZone: 'Europe/London',
};
const NOW = new Date('2026-12-10T12:00:00.000Z');

function seat(
  startsAt: string,
  minutes = 60,
  changes: { status?: string; noShowAt?: Date | null; noShowReversedAt?: Date | null } = {},
): HomeSeat {
  const start = new Date(startsAt);
  return {
    noShowAt: changes.noShowAt ?? null,
    noShowReversedAt: changes.noShowReversedAt ?? null,
    session: {
      status: changes.status ?? 'COMPLETED',
      startsAt: start,
      endsAt: new Date(start.getTime() + minutes * 60_000),
      minutes,
    },
  };
}

describe('weekTotals', () => {
  it('counts booked sessions this week and the minutes of those that have ended', () => {
    const totals = weekTotals(
      [
        seat('2026-12-07T19:00:00.000Z', 45),
        seat('2026-12-09T19:00:00.000Z', 60),
        // Later this week: booked, not practised yet.
        seat('2026-12-12T10:00:00.000Z', 90, { status: 'CONFIRMED' }),
        // In progress: booked, not practised yet.
        seat('2026-12-10T11:30:00.000Z', 60, { status: 'CONFIRMED' }),
      ],
      WEEK,
      NOW,
    );
    expect(totals).toEqual({ sessions: 4, practiceMinutes: 105 });
  });

  it('leaves out other weeks and sessions that didn’t happen', () => {
    const totals = weekTotals(
      [
        seat('2026-12-06T19:00:00.000Z'),
        seat('2026-12-14T00:00:00.000Z', 60, { status: 'CONFIRMED' }),
        seat('2026-12-08T19:00:00.000Z', 60, { status: 'CANCELLED' }),
        seat('2026-12-08T20:00:00.000Z', 60, { status: 'NO_SHOW' }),
      ],
      WEEK,
      NOW,
    );
    expect(totals).toEqual({ sessions: 0, practiceMinutes: 0 });
  });

  it('counts no practice for a session the candidate was marked as missing, unless reversed', () => {
    const marked = new Date('2026-12-08T19:15:00.000Z');
    const totals = weekTotals(
      [
        seat('2026-12-08T19:00:00.000Z', 60, { noShowAt: marked }),
        seat('2026-12-09T19:00:00.000Z', 30, { noShowAt: marked, noShowReversedAt: NOW }),
      ],
      WEEK,
      NOW,
    );
    expect(totals).toEqual({ sessions: 2, practiceMinutes: 30 });
  });
});

describe('profileOf', () => {
  const ALL = [
    'welcome',
    'location',
    'profession',
    'exam',
    'exam-days',
    'subjects',
    'study-style',
    'visibility',
  ];

  it('is 100% with every step answered and a photo', () => {
    expect(profileOf(ALL, true)).toEqual({ completion: 100, missing: [] });
  });

  it('lists skipped steps in step order, then the photo', () => {
    const answered = ALL.filter((step) => step !== 'subjects' && step !== 'profession');
    expect(profileOf(answered, false)).toEqual({
      completion: 65,
      missing: ['profession', 'subjects', 'photo'],
    });
  });

  it('ignores unknown step names', () => {
    expect(profileOf([...ALL, 'old-step'], false)).toEqual({ completion: 90, missing: ['photo'] });
  });
});
