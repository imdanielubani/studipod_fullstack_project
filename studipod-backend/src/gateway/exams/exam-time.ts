const OFFSET = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/;

/**
 * The UTC offset of an IANA time zone at a moment, in minutes (London in winter 0, Lagos 60,
 * New York in winter -300). Null for a zone the runtime doesn't know.
 */
export function utcOffsetMinutes(timeZone: string, at: Date): number | null {
  let name: string | undefined;
  try {
    name = new Intl.DateTimeFormat('en-GB', { timeZone, timeZoneName: 'longOffset' })
      .formatToParts(at)
      .find((part) => part.type === 'timeZoneName')?.value;
  } catch {
    return null;
  }
  if (name === 'GMT') return 0;
  const match = OFFSET.exec(name ?? '');
  if (!match) return null;
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0);
  return match[1] === '-' ? -minutes : minutes;
}

/** Whether two time zones are within `window` minutes of each other at that moment. */
export function isNearby(a: string, b: string, at: Date, window: number): boolean {
  const first = utcOffsetMinutes(a, at);
  const second = utcOffsetMinutes(b, at);
  return first !== null && second !== null && Math.abs(first - second) <= window;
}
