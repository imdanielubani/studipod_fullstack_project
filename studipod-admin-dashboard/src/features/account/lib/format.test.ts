import { describe, expect, it } from 'vitest';

import {
  describePasswordAge,
  formatDay,
  formatDayTime,
  formatLastActive,
  formatMoment,
  formatTimeZone,
  otherSessions,
} from './format';

const NOW = new Date(2026, 11, 1, 16, 45);

describe('formatTimeZone', () => {
  it('names the zone and its offset from UTC', () => {
    expect(formatTimeZone('Africa/Lagos', NOW)).toBe('West Africa Time (UTC+1)');
    expect(formatTimeZone('Europe/London', NOW)).toMatch(/ \(UTC\+0\)$/);
  });

  it('falls back to the IANA name for an unknown zone', () => {
    expect(formatTimeZone('Not/AZone', NOW)).toBe('Not/AZone');
  });
});

describe('dates and times', () => {
  it('shows "Today" or the date for member since', () => {
    expect(formatDay(new Date(2026, 11, 1, 8, 0).toISOString(), NOW)).toBe('Today');
    expect(formatDay(new Date(2026, 0, 12, 9, 30).toISOString(), NOW)).toBe('12 Jan 2026');
  });

  it('shows today, yesterday, this year and older moments', () => {
    const real = new Date();
    const today = new Date(real.getFullYear(), real.getMonth(), real.getDate(), 8, 14);
    const yesterday = new Date(today.getTime() - 24 * 60 * 60_000);
    yesterday.setHours(22, 41);
    expect(formatDayTime(today.toISOString(), real)).toBe('Today, 08:14');
    expect(formatDayTime(yesterday.toISOString(), real)).toBe('Yesterday, 22:41');
    expect(formatDayTime(new Date(2025, 10, 23, 10, 2).toISOString(), NOW)).toBe(
      '23 Nov 2025, 10:02',
    );
  });

  it('says "Just now" within a minute', () => {
    expect(formatMoment(new Date(NOW.getTime() - 20_000).toISOString(), NOW)).toBe('Just now');
  });

  it('describes when a session was last active', () => {
    const real = new Date();
    expect(formatLastActive(real.toISOString(), true)).toBe('Active now');
    expect(formatLastActive(new Date(real.getTime() - 2 * 60 * 60_000).toISOString(), false)).toBe(
      '2 hours ago',
    );
  });
});

describe('describePasswordAge', () => {
  it('states the age and the rotation rule', () => {
    const changed = new Date(2026, 9, 20, 12, 0).toISOString();
    expect(describePasswordAge(changed, 90, NOW)).toBe(
      'Last changed 42 days ago · must be changed every 90 days',
    );
    expect(describePasswordAge(NOW.toISOString(), 90, NOW)).toBe(
      'Last changed today · must be changed every 90 days',
    );
  });

  it('flags an overdue password', () => {
    const changed = new Date(2026, 5, 1).toISOString();
    expect(describePasswordAge(changed, 90, NOW)).toMatch(/overdue, change it now$/);
  });
});

it('counts other sessions in words', () => {
  expect(otherSessions(1)).toBe('1 other session');
  expect(otherSessions(2)).toBe('2 other sessions');
});
