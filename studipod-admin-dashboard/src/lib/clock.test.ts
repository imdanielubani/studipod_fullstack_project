import { describe, expect, it } from 'vitest';

import { formatClock, formatClockAt, formatClockMinutes } from './clock';

describe('formatClock', () => {
  it.each([
    ['19:00', '7:00 PM'],
    ['09:30', '9:30 AM'],
    ['00:00', '12:00 AM'],
    ['12:00', '12:00 PM'],
    ['12:45', '12:45 PM'],
    ['23:59', '11:59 PM'],
    ['24:00', '12:00 AM'],
    ['7:05', '7:05 AM'],
  ])('reads %s as %s', (input, expected) => {
    expect(formatClock(input)).toBe(expected);
  });

  it.each(['', 'soon', '25:00', '12:60', '24:30', '1900'])('leaves %j unchanged', (input) => {
    expect(formatClock(input)).toBe(input);
  });
});

describe('formatClockMinutes', () => {
  it.each([
    [0, '12:00 AM'],
    [570, '9:30 AM'],
    [720, '12:00 PM'],
    [1140, '7:00 PM'],
    [1440, '12:00 AM'],
  ])('reads %i minutes as %s', (minutes, expected) => {
    expect(formatClockMinutes(minutes)).toBe(expected);
  });
});

describe('formatClockAt', () => {
  it('reads the wall clock in the given time zone with uppercase AM/PM', () => {
    const at = new Date('2026-12-17T19:00:00Z');
    expect(formatClockAt(at, 'UTC')).toBe('7:00 PM');
    expect(formatClockAt(at, 'Africa/Lagos')).toBe('8:00 PM');
    expect(formatClockAt('2026-12-17T00:05:00Z', 'UTC')).toBe('12:05 AM');
    expect(formatClockAt(Date.UTC(2026, 11, 17, 9, 30), 'UTC')).toBe('9:30 AM');
  });

  it('uses the local zone by default', () => {
    const at = new Date(2026, 11, 17, 21, 15);
    expect(formatClockAt(at)).toBe('9:15 PM');
  });
});
