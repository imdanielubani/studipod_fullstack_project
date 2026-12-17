/**
 * Clock times as candidates read them: 12-hour with AM and PM ("7:00 PM", "12:30 AM").
 * Values sent to and from the API stay 24-hour "HH:mm"; only what is shown changes.
 */

const MINUTES_PER_DAY = 24 * 60;

/** "7:00 PM" from minutes after midnight (1440, the end of a day, is "12:00 AM"). */
export function formatClockMinutes(totalMinutes: number): string {
  const minutes =
    ((Math.round(totalMinutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hour24 = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(minute).padStart(2, '0')} ${hour24 < 12 ? 'AM' : 'PM'}`;
}

/** "7:00 PM" from a 24-hour "19:00" (or "19:00:00"). Anything else is returned as it is. */
export function formatClock(hhmm: string): string {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(hhmm.trim());
  if (!match) return hhmm;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 24 || minutes > 59) return hhmm;
  return formatClockMinutes(hours * 60 + minutes);
}

/** "7:00 PM" for an instant, in `timeZone` (the browser's own when left out). */
export function formatClockAt(date: Date, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    ...(timeZone ? { timeZone } : {}),
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? 0);
  return formatClockMinutes(hour * 60 + minute);
}
