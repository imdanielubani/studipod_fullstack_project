import { describe, expect, it } from 'vitest';

import {
  formatClock,
  formatClockAt,
  formatClockMinutes,
  formatClocksInText,
} from '@/lib/utilities/clock';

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

describe('formatClocksInText', () => {
  it('turns server-written 12-hour times into 24-hour when that is chosen', () => {
    expect(
      formatClocksInText('Thu 26 Nov, 7:00 PM to 8:00 PM. The room opens at 6:50 PM.', '24h'),
    ).toBe('Thu 26 Nov, 19:00 to 20:00. The room opens at 18:50.');
    expect(formatClocksInText('Starts 12:30 AM, ends 12:15 PM', '24h')).toBe(
      'Starts 00:30, ends 12:15',
    );
  });

  it('leaves 12-hour text and times people typed as they are', () => {
    expect(formatClocksInText('Sun 29 Nov, 2:00 PM to 3:00 PM', '12h')).toBe(
      'Sun 29 Nov, 2:00 PM to 3:00 PM',
    );
    expect(formatClocksInText('“See you at 19:00!”', '24h')).toBe('“See you at 19:00!”');
    expect(formatClocksInText('Score 13:45 AM', '24h')).toBe('Score 13:45 AM');
  });
});
