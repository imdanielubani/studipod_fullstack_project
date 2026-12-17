/**
 * Clock times staff read in the console are always 12-hour with an uppercase
 * AM/PM and no leading zero on the hour: "7:00 PM", "9:30 AM", "12:00 AM".
 * These helpers only format text for display; stored and sent values stay
 * 24-hour.
 */

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const CLOCK_PATTERN = /^(\d{1,2}):(\d{2})$/;

const toTwelveHour = (hours: number, minutes: number): string => {
  const hour = hours % 24;
  const suffix = hour < 12 ? 'AM' : 'PM';
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour}:${String(minutes).padStart(2, '0')} ${suffix}`;
};

/** '19:00' → '7:00 PM'. Anything that is not an "HH:mm" time comes back unchanged. */
export const formatClock = (value: string): string => {
  const match = CLOCK_PATTERN.exec(value.trim());
  if (!match) return value;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 24 || minutes > 59 || (hours === 24 && minutes !== 0)) return value;
  return toTwelveHour(hours, minutes);
};

/** Minutes after midnight → '7:00 PM'. 1440 reads as midnight, '12:00 AM'. */
export const formatClockMinutes = (totalMinutes: number): string => {
  const wrapped =
    ((Math.round(totalMinutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return toTwelveHour(Math.floor(wrapped / MINUTES_PER_HOUR), wrapped % MINUTES_PER_HOUR);
};

/** A moment → '7:00 PM' on the wall clock of `timeZone` (the viewer's own zone by default). */
export const formatClockAt = (date: Date | number | string, timeZone?: string): string => {
  const at = date instanceof Date ? date : new Date(date);
  const parts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    ...(timeZone ? { timeZone } : {}),
  }).formatToParts(at);
  const read = (type: 'hour' | 'minute') =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  return toTwelveHour(read('hour'), read('minute'));
};
