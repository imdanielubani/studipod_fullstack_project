import { gmtOffset } from '@/features/onboarding/components/exam-days/exam-days-utils';

import type { IsoDate } from './calendar-dates';

/** A timezone as the calendar labels it. */
export type CalendarZone = {
  /** IANA name, "America/New_York". */
  name: string;
  /** "New York". */
  city: string;
  /** Over the gutter column: "NY", or the offset. */
  short: string;
  /** "GMT+0", "GMT-5", "GMT+5:30". */
  offset: string;
};

const OFFSET = /^GMT([+\-−])(\d{1,2})(?::(\d{2}))?$/;

/** Minutes ahead of GMT for a "GMT-5" style label (0 for "GMT+0" or anything unreadable). */
export function offsetMinutesOf(label: string): number {
  const match = OFFSET.exec(label);
  if (!match) return 0;
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0);
  return match[1] === '+' ? minutes : -minutes;
}

/** "America/Argentina/Buenos_Aires" gives "Buenos Aires". */
export function zoneCity(name: string): string {
  return (name.split('/').at(-1) ?? name).replaceAll('_', ' ');
}

/** A zone labelled at a moment (offsets move with daylight saving). */
export function zoneAt(name: string, at: Date): CalendarZone {
  const offset = gmtOffset(name, at);
  return { name, city: zoneCity(name), short: offset, offset };
}

/** Midday UTC on a day: the moment a day's offsets are read at. */
export function middayOf(date: IsoDate): Date {
  return new Date(`${date}T12:00:00Z`);
}

/** How far the second zone's clock is ahead of the home zone's on a day, in minutes. */
export function secondZoneDifference(home: string, second: string, date: IsoDate): number {
  const at = middayOf(date);
  return offsetMinutesOf(gmtOffset(second, at)) - offsetMinutesOf(gmtOffset(home, at));
}

/** Every IANA zone this browser knows, by name (empty where it can't list them). */
export function knownTimeZones(): readonly string[] {
  try {
    return Intl.supportedValuesOf('timeZone');
  } catch {
    return [];
  }
}
