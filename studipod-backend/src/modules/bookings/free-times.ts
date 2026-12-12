import { utcOffsetHours } from '../matching/timezones';

// Times two or more candidates are all free, from the exam days they chose in onboarding.
//
// Each candidate saves dated windows ("2027-09-14, evening, 18:00 to 21:00") in their own
// time zone. Every window is turned into a UTC interval, the intervals are intersected
// across the candidates, their confirmed sessions are taken out, and what is left is cut
// into back-to-back slots of the session length, starting on a quarter hour.

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export interface Interval {
  readonly start: number;
  readonly end: number;
}

export interface DatedWindow {
  readonly date: string;
  readonly start: string;
  readonly end: string;
}

/** The UTC moment of a wall-clock date and time in an IANA time zone, or null if invalid. */
export function zonedToUtc(date: string, time: string, timeZone: string): Date | null {
  const timeMatch = TIME_PATTERN.exec(time);
  if (!DATE_PATTERN.test(date) || !timeMatch) return null;
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const guess = Date.UTC(year, month - 1, day, Number(timeMatch[1]), Number(timeMatch[2]));
  const first = utcOffsetHours(timeZone, new Date(guess));
  if (first === null) return null;
  const shifted = guess - first * HOUR_MS;
  // Around a clock change the offset at the real moment can differ from the first guess.
  const second = utcOffsetHours(timeZone, new Date(shifted)) ?? first;
  return new Date(guess - second * HOUR_MS);
}

/** A candidate's dated windows as UTC intervals, merged and sorted. */
export function windowsInUtc(windows: readonly DatedWindow[], timeZone: string): Interval[] {
  const intervals: Interval[] = [];
  for (const window of windows) {
    const start = zonedToUtc(window.date, window.start, timeZone);
    const end = zonedToUtc(window.date, window.end, timeZone);
    if (start && end && end > start) intervals.push({ start: start.getTime(), end: end.getTime() });
  }
  return merge(intervals);
}

function merge(intervals: readonly Interval[]): Interval[] {
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const merged: Interval[] = [];
  for (const interval of sorted) {
    const last = merged[merged.length - 1];
    if (last && interval.start <= last.end) {
      merged[merged.length - 1] = { start: last.start, end: Math.max(last.end, interval.end) };
    } else {
      merged.push(interval);
    }
  }
  return merged;
}

/** Where both lists overlap. */
export function intersect(first: readonly Interval[], second: readonly Interval[]): Interval[] {
  const result: Interval[] = [];
  for (const a of first) {
    for (const b of second) {
      const start = Math.max(a.start, b.start);
      const end = Math.min(a.end, b.end);
      if (end > start) result.push({ start, end });
    }
  }
  return merge(result);
}

/** The free intervals with the busy ones taken out. */
export function subtract(free: readonly Interval[], busy: readonly Interval[]): Interval[] {
  let remaining = [...free];
  for (const block of busy) {
    remaining = remaining.flatMap((interval) => {
      if (block.end <= interval.start || block.start >= interval.end) return [interval];
      const parts: Interval[] = [];
      if (block.start > interval.start) parts.push({ start: interval.start, end: block.start });
      if (block.end < interval.end) parts.push({ start: block.end, end: interval.end });
      return parts;
    });
  }
  return remaining;
}

/**
 * Back-to-back slots of `minutes` inside the intervals, starting on a `step`-minute boundary
 * and no earlier than `from`, at most `max` of them.
 */
export function slotsWithin(
  intervals: readonly Interval[],
  minutes: number,
  from: number,
  stepMinutes: number,
  max: number,
): Interval[] {
  const length = minutes * MINUTE_MS;
  const step = stepMinutes * MINUTE_MS;
  const slots: Interval[] = [];
  for (const interval of intervals) {
    let start = Math.ceil(Math.max(interval.start, from) / step) * step;
    while (start + length <= interval.end && slots.length < max) {
      slots.push({ start, end: start + length });
      start += length;
    }
    if (slots.length >= max) break;
  }
  return slots;
}
