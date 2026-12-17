/** "7:00 PM": 12-hour with AM and PM, in `timeZone` (UTC when unknown or invalid). */
export function formatClockAt(date: Date, timeZone: string | null = 'UTC'): string {
  const read = (zone: string): string => {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
    const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? 0);
    const minute = parts.find((part) => part.type === 'minute')?.value ?? '00';
    return `${hour % 12 === 0 ? 12 : hour % 12}:${minute} ${hour < 12 ? 'AM' : 'PM'}`;
  };
  try {
    return read(timeZone ?? 'UTC');
  } catch {
    return read('UTC');
  }
}

/** "1 Dec 2026, 10:15 AM UTC" */
export function formatUtc(date: Date): string {
  const day = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
  return `${day}, ${formatClockAt(date)} UTC`;
}

/** "22 December 2026" in UTC. */
export function formatEmailDate(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}
