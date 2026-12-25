import { afterEach, describe, expect, it } from 'vitest';

import {
  dayLabel,
  dayMonth,
  dayMonthYear,
  longDate,
  longDateWithYear,
  monthLabel,
  shortDate,
  shortDateWithYear,
  weekRangeLabel,
} from '@/features/calendar/lib/calendar-dates';
import { rangeLabels } from '@/features/calendar/lib/calendar-nav';
import { formatExamDate } from '@/features/dashboard/lib/format';
import { buildThread, listTimeOf } from '@/features/messaging/lib/message-mapper';
import { fullTime, timeAgo } from '@/features/notifications/lib/notification-time';
import {
  calendarDays,
  startingTimeOf,
} from '@/features/sessions/components/new-session/new-session-data';
import { isoOfLabel, labelOf, showDates } from '@/features/sessions/lib/session-dates';
import { zoned } from '@/features/sessions/lib/session-mapper';
import { formatDay as billingDay } from '@/features/subscriptions/lib/billing';
import { lastSeenOf } from '@/lib/presence/presence-status';
import {
  numericDay,
  numericDayRange,
  setDateFormat,
  setWeekStart,
} from '@/lib/utilities/date-preferences';
import { formatDatesInText } from '@/lib/utilities/date-text';

afterEach(() => {
  setDateFormat('weekday');
  setWeekStart('monday');
});

const NOV_26 = { year: 2026, month: 11, day: 26 };

describe('the date format rules', () => {
  it('writes one day in each format, with and without its year', () => {
    expect(numericDay(NOV_26, {}, 'weekday')).toBeNull();
    expect(numericDay(NOV_26, {}, 'numeric')).toBe('26/11/2026');
    expect(numericDay(NOV_26, { withYear: false }, 'numeric')).toBe('26/11');
    expect(numericDay({ year: 2026, month: 12, day: 5 }, { withYear: false }, 'numeric')).toBe(
      '05/12',
    );
    // ISO 8601 has no everyday form without the year.
    expect(numericDay(NOV_26, { withYear: false }, 'iso')).toBe('2026-11-26');
  });

  it('writes a run of days with the year once', () => {
    const from = { year: 2026, month: 11, day: 23 };
    const to = { year: 2026, month: 11, day: 29 };
    expect(numericDayRange(from, to, {}, 'numeric')).toBe('23/11 – 29/11/2026');
    expect(numericDayRange(from, to, { gap: '–' }, 'iso')).toBe('2026-11-23–2026-11-29');
    expect(
      numericDayRange(
        { year: 2026, month: 12, day: 28 },
        { year: 2027, month: 1, day: 3 },
        {},
        'numeric',
      ),
    ).toBe('28/12/2026 – 03/01/2027');
    expect(numericDayRange(from, to, {}, 'weekday')).toBeNull();
  });

  it('rewrites worded dates in text, leaving times and relative words alone', () => {
    const near = new Date(2026, 10, 26);
    const text = 'Wed 25 Nov, 8:22 PM · Today, 7:00 PM · 10:30 AM';
    expect(formatDatesInText(text, { near, format: 'weekday' })).toBe(text);
    expect(formatDatesInText(text, { near, format: 'numeric' })).toBe(
      '25/11, 8:22 PM · Today, 7:00 PM · 10:30 AM',
    );
    expect(formatDatesInText('Thursday 26 November 2026', { near, format: 'iso' })).toBe(
      '2026-11-26',
    );
    // A day without its year is the one nearest to today: early January is next year.
    expect(formatDatesInText('Sat 2 Jan', { near, format: 'iso' })).toBe('2027-01-02');
    expect(formatDatesInText('15–16 Sep 2027', { near, format: 'numeric' })).toBe(
      '15/09 – 16/09/2027',
    );
    // A weekday on its own and "Sept" spellings.
    expect(formatDatesInText('on Thu', { near, format: 'numeric' })).toBe('on Thu');
    expect(formatDatesInText('Tue 15 Sept', { near, format: 'numeric' })).toBe('15/09');
  });
});

describe('calendar and session dates', () => {
  it('keeps the default words exactly as before', () => {
    expect(shortDate('2026-11-26')).toBe('Thu 26 Nov');
    expect(shortDateWithYear('2026-11-26')).toBe('Thu 26 Nov 2026');
    expect(longDate('2026-11-26')).toBe('Thursday 26 November');
    expect(longDateWithYear('2026-11-26')).toBe('Thursday 26 November 2026');
    expect(dayMonth('2026-11-26')).toBe('26 Nov');
    expect(dayMonthYear('2026-11-26')).toBe('26 Nov 2026');
    expect(weekRangeLabel('2026-11-26')).toBe('23 – 29 November 2026');
    expect(weekRangeLabel('2026-11-26', true)).toBe('23–29 Nov 2026');
    expect(formatExamDate('2027-09-15')).toBe('15 Sep 2027');
  });

  it('follows the numeric and iso formats, months staying words', () => {
    setDateFormat('numeric');
    expect(shortDate('2026-11-26')).toBe('26/11');
    expect(longDate('2026-11-26')).toBe('26/11');
    expect(shortDateWithYear('2026-11-26')).toBe('26/11/2026');
    expect(longDateWithYear('2026-11-26')).toBe('26/11/2026');
    expect(weekRangeLabel('2026-11-26')).toBe('23/11 – 29/11/2026');
    expect(weekRangeLabel('2026-11-26', true)).toBe('23/11–29/11/2026');
    expect(monthLabel('2026-11-26')).toBe('November 2026');
    expect(formatExamDate('2027-09-15')).toBe('15/09/2027');
    expect(rangeLabels('day', '2026-11-26')).toEqual({ long: '26/11/2026', short: '26/11/2026' });

    setDateFormat('iso');
    setWeekStart('sunday');
    expect(weekRangeLabel('2026-11-26')).toBe('2026-11-22 – 2026-11-28');
    expect(rangeLabels('week', '2026-11-26').short).toBe('2026-11-22–2026-11-28');
  });

  it('keeps the labels sessions work with, and shows them in the chosen format', () => {
    setDateFormat('numeric');
    expect(dayLabel('2026-12-01')).toBe('Tue 1 Dec');
    expect(labelOf('2026-12-01')).toBe('Tue 1 Dec');
    expect(zoned('2026-12-01T19:00:00.000Z', 'UTC').label).toBe('Tue 1 Dec');
    expect(isoOfLabel('Tue 1 Dec', '2026-11-26')).toBe('2026-12-01');
    expect(showDates('Tue 1 Dec')).toMatch(/^01\/12$/);
    expect(startingTimeOf('2026-12-14', '19:00').date).toBe('Mon 14 Dec');
  });

  it('the new-session date list shows the chosen format but keeps its labels', () => {
    setDateFormat('iso');
    const [first] = calendarDays();
    if (!first) throw new Error('No days offered');
    expect(first.label).toMatch(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d{1,2} [A-Z][a-z]{2}$/);
    expect(first.longLabel).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('dates elsewhere', () => {
  const now = new Date(2026, 11, 20, 12, 0).getTime();
  const nov4 = new Date(2026, 10, 4, 9, 30).getTime();

  it('lists, notifications and last seen', () => {
    const words = { today: 'Today', yesterday: 'Yesterday' };
    const timeWords = { now: 'Now', minutes: String, hours: String, yesterday: 'Yesterday' };
    expect(listTimeOf(nov4, now, words)).toBe('4 Nov');
    expect(lastSeenOf(nov4, now)).toBe('on 4 Nov');
    expect(timeAgo(new Date(nov4).toISOString(), now, timeWords)).toBe('4 Nov');

    setDateFormat('numeric');
    expect(listTimeOf(nov4, now, words)).toBe('04/11');
    expect(lastSeenOf(nov4, now)).toBe('on 04/11');
    expect(timeAgo(new Date(nov4).toISOString(), now, timeWords)).toBe('04/11');
    expect(fullTime(new Date(nov4).toISOString())).toMatch(/^04\/11\/2026, /);
    // Relative words stay words.
    expect(listTimeOf(now - 86_400_000, now, words)).toBe('Yesterday');
  });

  it('the day separators between messages', () => {
    const at = new Date(2026, 10, 25, 20, 14).getTime();
    const item = {
      kind: 'text' as const,
      id: 'm1',
      from: 'sarah',
      text: 'Hello',
      time: '20:14',
      at,
    };
    const words = { today: 'Today', yesterday: 'Yesterday' };
    const before = buildThread([item] as never, [], words, now);
    expect(before[0]).toMatchObject({ kind: 'date', label: 'Wednesday 25 Nov' });
    setDateFormat('numeric');
    const after = buildThread([item] as never, [], words, now);
    expect(after[0]).toMatchObject({ kind: 'date', label: '25/11', shortLabel: '25/11' });
  });

  it('billing days', () => {
    expect(billingDay('2026-12-26', 'long')).toBe('26 Dec 2026');
    setDateFormat('numeric');
    expect(billingDay('2026-12-26', 'long')).toBe('26/12/2026');
    expect(billingDay('2026-12-26', 'short')).toBe('26/12');
    expect(billingDay('2026-12-26', 'month')).toBe('December 2026');
  });
});
