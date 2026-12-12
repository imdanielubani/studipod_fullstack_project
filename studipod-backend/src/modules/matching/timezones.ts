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
