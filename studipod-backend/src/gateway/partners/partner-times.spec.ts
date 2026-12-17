import { ApiException } from '../../common/exceptions/api.exception';
import type { CandidateAnswers } from '../../modules/matching/matching-pool.service';
import { zonedInstant } from '../../modules/matching/timezones';
import {
  availabilityOf,
  checkSuggestedTimes,
  readSuggestedTimes,
  suggestableTimes,
  suggestedTimesView,
  upcomingWindows,
  type StudyTime,
} from './partner-times';

const NOW = new Date('2027-09-10T12:00:00.000Z');

type Day = { date: string; slot: 'morning' | 'afternoon' | 'evening'; start: string; end: string };

function person(
  timezone: string | null,
  days: readonly Day[],
  showAvailability?: boolean,
): CandidateAnswers {
  return {
    ...(timezone ? { location: { homeCountry: 'GB', regionId: 'london', timezone } } : {}),
    'exam-days': { days },
    ...(showAvailability === undefined
      ? {}
      : {
          visibility: {
            visibility: 'same-exam' as const,
            showProfession: true,
            showEducationLevel: true,
            showExamDate: true,
            showAvailability,
          },
        }),
  };
}

const EVENING_14: Day = { date: '2027-09-14', slot: 'evening', start: '18:00', end: '21:00' };
const EVENING_16: Day = { date: '2027-09-16', slot: 'evening', start: '18:00', end: '21:00' };
const MORNING_18: Day = { date: '2027-09-18', slot: 'morning', start: '09:00', end: '11:00' };
const PAST: Day = { date: '2027-09-01', slot: 'evening', start: '18:00', end: '21:00' };

function issueOf(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    if (error instanceof ApiException) return error.details[0]?.issue ?? 'thrown';
    throw error;
  }
  return undefined;
}

describe('zonedInstant', () => {
  it('turns a wall-clock time into the real moment, with daylight saving', () => {
    expect(zonedInstant('2027-09-14', '18:00', 'Europe/London')?.toISOString()).toBe(
      '2027-09-14T17:00:00.000Z',
    );
    expect(zonedInstant('2027-12-14', '18:00', 'Europe/London')?.toISOString()).toBe(
      '2027-12-14T18:00:00.000Z',
    );
    expect(zonedInstant('2027-09-14', '18:00', 'Asia/Kolkata')?.toISOString()).toBe(
      '2027-09-14T12:30:00.000Z',
    );
  });

  it('is null for an unknown zone or a malformed time', () => {
    expect(zonedInstant('2027-09-14', '18:00', 'Not/AZone')).toBeNull();
    expect(zonedInstant('2027-09-14', 'evening', 'Europe/London')).toBeNull();
  });
});

describe('availabilityOf (the profile’s “I’m available to study”)', () => {
  it('lists their times still ahead, soonest first, with the real moments and their zone', () => {
    const view = availabilityOf(person('Europe/London', [EVENING_16, PAST, EVENING_14]), NOW);
    expect(view.visible).toBe(true);
    expect(view.timezone).toBe('Europe/London');
    expect(view.windows).toEqual([
      { ...EVENING_14, startsAt: '2027-09-14T17:00:00.000Z', endsAt: '2027-09-14T20:00:00.000Z' },
      { ...EVENING_16, startsAt: '2027-09-16T17:00:00.000Z', endsAt: '2027-09-16T20:00:00.000Z' },
    ]);
  });

  it('shows nothing, and says so, when they keep their availability private', () => {
    expect(availabilityOf(person('Europe/London', [EVENING_14], false), NOW)).toEqual({
      visible: false,
      timezone: null,
      windows: [],
    });
  });

  it('keeps the dates without real moments when they gave no time zone', () => {
    const [window] = availabilityOf(person(null, [EVENING_14]), NOW).windows;
    expect(window).toMatchObject({ date: '2027-09-14', startsAt: null, endsAt: null });
  });

  it('fills the part of the day’s hours for an older answer without times', () => {
    const old = { 'exam-days': { days: [{ date: '2027-09-14', slot: 'evening' as const }] } };
    expect(upcomingWindows(old, NOW)[0]).toMatchObject({ start: '18:00', end: '23:30' });
  });
});

describe('suggestableTimes (the Connect popup)', () => {
  it('puts the times you are both free first, marked', () => {
    const mine = person('Europe/London', [EVENING_14, EVENING_16, MORNING_18]);
    // 19:00 to 20:00 in London is 18:00 to 19:00 UTC: inside my evening of the 16th.
    const theirs = person('UTC', [
      { date: '2027-09-16', slot: 'evening', start: '18:00', end: '19:00' },
    ]);
    const view = suggestableTimes(mine, theirs, NOW);
    expect(view.timezone).toBe('Europe/London');
    expect(view.items.map((item) => [item.date, item.bothFree])).toEqual([
      ['2027-09-16', true],
      ['2027-09-14', false],
      ['2027-09-18', false],
    ]);
  });

  it('never marks overlaps with someone who keeps their availability private', () => {
    const mine = person('Europe/London', [EVENING_14]);
    const theirs = person('Europe/London', [EVENING_14], false);
    expect(suggestableTimes(mine, theirs, NOW).items[0]?.bothFree).toBe(false);
  });

  it('is empty without study days', () => {
    expect(suggestableTimes(person('Europe/London', []), person(null, []), NOW).items).toEqual([]);
  });
});

describe('checkSuggestedTimes (sending a request)', () => {
  const mine = person('Europe/London', [EVENING_14, EVENING_16, MORNING_18, PAST]);
  const time = (day: Day): StudyTime => ({ ...day });

  it('is optional: nothing suggested keeps working for older webapps', () => {
    expect(checkSuggestedTimes(undefined, mine, NOW)).toEqual([]);
    expect(checkSuggestedTimes([], mine, NOW)).toEqual([]);
  });

  it('keeps up to three of the sender’s own times, with their time zone', () => {
    expect(checkSuggestedTimes([time(EVENING_14), time(MORNING_18)], mine, NOW)).toEqual([
      { ...EVENING_14, timezone: 'Europe/London' },
      { ...MORNING_18, timezone: 'Europe/London' },
    ]);
  });

  it('refuses more than three', () => {
    const four = [EVENING_14, EVENING_16, MORNING_18, { ...EVENING_16, start: '19:00' }];
    expect(issueOf(() => checkSuggestedTimes(four.map(time), mine, NOW))).toBe('too_many');
  });

  it('refuses a time that isn’t in the sender’s availability', () => {
    const other = { ...EVENING_14, start: '19:00' };
    expect(issueOf(() => checkSuggestedTimes([other], mine, NOW))).toBe('not_available');
    const elsewhere = { ...EVENING_14, date: '2027-09-15' };
    expect(issueOf(() => checkSuggestedTimes([elsewhere], mine, NOW))).toBe('not_available');
  });

  it('refuses a time that has passed', () => {
    expect(issueOf(() => checkSuggestedTimes([time(PAST)], mine, NOW))).toBe('not_available');
  });

  it('refuses the same time twice', () => {
    expect(
      issueOf(() => checkSuggestedTimes([time(EVENING_14), time(EVENING_14)], mine, NOW)),
    ).toBe('duplicate');
  });
});

describe('suggestedTimesView (Requests)', () => {
  it('reads what was stored, drops anything malformed and past, and marks both free', () => {
    const stored = readSuggestedTimes([
      { ...EVENING_14, timezone: 'Europe/London' },
      { ...PAST, timezone: 'Europe/London' },
      { date: '<b>', slot: 'evening', start: '18:00', end: '21:00' },
      'nonsense',
    ]);
    expect(stored).toHaveLength(2);
    const free = upcomingWindows(person('Europe/London', [EVENING_14]), NOW);
    expect(suggestedTimesView(stored, free, NOW)).toEqual([
      {
        ...EVENING_14,
        startsAt: '2027-09-14T17:00:00.000Z',
        endsAt: '2027-09-14T20:00:00.000Z',
        bothFree: true,
      },
    ]);
  });

  it('reads an older request (no suggested times) as none', () => {
    expect(readSuggestedTimes(null)).toEqual([]);
    expect(readSuggestedTimes([])).toEqual([]);
  });
});
