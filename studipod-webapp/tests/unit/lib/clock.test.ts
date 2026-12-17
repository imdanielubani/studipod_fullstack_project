import { describe, expect, it } from 'vitest';

import { formatClock, formatClockAt, formatClockMinutes } from '@/lib/utilities/clock';

describe('clock times', () => {
  it('writes 24-hour times with AM and PM', () => {
    expect(formatClock('19:00')).toBe('7:00 PM');
    expect(formatClock('09:30')).toBe('9:30 AM');
    expect(formatClock('00:00')).toBe('12:00 AM');
    expect(formatClock('12:00')).toBe('12:00 PM');
    expect(formatClock('12:45')).toBe('12:45 PM');
    expect(formatClock('24:00')).toBe('12:00 AM');
    expect(formatClock('18:00:00')).toBe('6:00 PM');
  });

  it('leaves anything that is not a time as it is', () => {
    expect(formatClock('')).toBe('');
    expect(formatClock('soon')).toBe('soon');
    expect(formatClock('25:00')).toBe('25:00');
  });

  it('works from minutes after midnight', () => {
    expect(formatClockMinutes(0)).toBe('12:00 AM');
    expect(formatClockMinutes(13 * 60 + 5)).toBe('1:05 PM');
    expect(formatClockMinutes(24 * 60)).toBe('12:00 AM');
    expect(formatClockMinutes(-30)).toBe('11:30 PM');
  });

  it('shows an instant in a time zone', () => {
    const instant = new Date('2026-12-17T19:30:00Z');
    expect(formatClockAt(instant, 'Europe/London')).toBe('7:30 PM');
    expect(formatClockAt(instant, 'Africa/Lagos')).toBe('8:30 PM');
    expect(formatClockAt(instant, 'America/New_York')).toBe('2:30 PM');
  });
});
