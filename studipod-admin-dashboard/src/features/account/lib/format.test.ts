import { describe, expect, it } from 'vitest';

import {
  describeDaysSinceChange,
  describePasswordAge,
  formatDay,
  formatDayTime,
  formatLastActive,
  formatMoment,
  formatTimeZone,
  mostRecent,
  otherSessions,
  passwordHealth,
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
    expect(formatDayTime(today.toISOString(), real)).toBe('Today, 8:14 AM');
    expect(formatDayTime(yesterday.toISOString(), real)).toBe('Yesterday, 10:41 PM');
    expect(formatDayTime(new Date(2025, 10, 23, 10, 2).toISOString(), NOW)).toBe(
      '23 Nov 2025, 10:02 AM',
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

describe('passwordHealth', () => {
  const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

  it('is healthy while more than 14 days are left', () => {
    expect(passwordHealth(daysAgo(42), 90, NOW)).toEqual({
      status: 'healthy',
      daysSinceChange: 42,
      daysLeft: 48,
    });
    expect(passwordHealth(daysAgo(75), 90, NOW).status).toBe('healthy');
  });

  it('expires soon with 14 days or fewer left', () => {
    expect(passwordHealth(daysAgo(76), 90, NOW)).toEqual({
      status: 'expiring',
      daysSinceChange: 76,
      daysLeft: 14,
    });
    expect(passwordHealth(daysAgo(89), 90, NOW).daysLeft).toBe(1);
  });

  it('is expired on and after the last allowed day', () => {
    expect(passwordHealth(daysAgo(90), 90, NOW).status).toBe('expired');
    expect(passwordHealth(daysAgo(120), 90, NOW)).toEqual({
      status: 'expired',
      daysSinceChange: 120,
      daysLeft: 0,
    });
  });

  it('never counts a change in the future as negative days', () => {
    expect(passwordHealth(daysAgo(-3), 90, NOW).daysSinceChange).toBe(0);
  });
});

describe('describeDaysSinceChange', () => {
  it('reads naturally for today, one day and many days', () => {
    expect(describeDaysSinceChange(0)).toBe('Changed today');
    expect(describeDaysSinceChange(1)).toBe('Changed 1 day ago');
    expect(describeDaysSinceChange(42)).toBe('Changed 42 days ago');
  });
});

describe('mostRecent', () => {
  it('returns the newest items first, capped at the limit, without changing the input', () => {
    const items = [
      { id: 'b', at: '2026-11-02T10:00:00.000Z' },
      { id: 'a', at: '2026-11-01T10:00:00.000Z' },
      { id: 'c', at: '2026-11-03T10:00:00.000Z' },
    ];
    expect(mostRecent(items, 2).map((item) => item.id)).toEqual(['c', 'b']);
    expect(items.map((item) => item.id)).toEqual(['b', 'a', 'c']);
  });
});
