// Time zone helpers for matching: offsets and local times from IANA names.

/** Hours from UTC for an IANA time zone at a moment (5.5 for India), or null when unknown. */
export function utcOffsetHours(timeZone: string, now: Date): number | null {
  try {
    const part = new Intl.DateTimeFormat('en-GB', { timeZone, timeZoneName: 'shortOffset' })
      .formatToParts(now)
      .find((item) => item.type === 'timeZoneName')?.value;
    const match = /^GMT(?:([+-])(\d{1,2})(?::(\d{2}))?)?$/.exec(part ?? '');
    if (!match) return null;
    if (!match[1]) return 0;
    const hours = Number(match[2]) + Number(match[3] ?? 0) / 60;
    return match[1] === '-' ? -hours : hours;
  } catch {
    return null;
  }
}

/** "19:05" in a time zone, or an empty string when the zone is unknown. */
export function localTime(timeZone: string, now: Date): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(now);
  } catch {
    return '';
  }
}

/**
 * The moment a wall-clock time on a date happens in an IANA time zone ("2027-09-14", "18:00",
 * "Europe/London" is 17:00 UTC in summer), or null when the zone is unknown. Daylight saving
 * is read at that moment, so a time near a change uses the right offset.
 */
export function zonedInstant(date: string, time: string, timeZone: string): Date | null {
  const [year, month, day] = date.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  if ([year, month, day, hours, minutes].some((part) => part === undefined || Number.isNaN(part))) {
    return null;
  }
  const wall = Date.UTC(year!, month! - 1, day, hours, minutes);
  const first = utcOffsetHours(timeZone, new Date(wall));
  if (first === null) return null;
  const guess = wall - first * 3_600_000;
  const second = utcOffsetHours(timeZone, new Date(guess));
  return new Date(second === null || second === first ? guess : wall - second * 3_600_000);
}
