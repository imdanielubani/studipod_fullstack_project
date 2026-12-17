/**
 * Clock times as candidates read them: 12-hour with AM and PM ("7:00 PM", "12:30 AM") unless
 * they chose 24-hour ("19:00") in Settings, Language & region. Values sent to and from the
 * API stay 24-hour "HH:mm"; only what is shown changes.
 */

export type ClockFormat = '12h' | '24h';

const MINUTES_PER_DAY = 24 * 60;

let currentFormat: ClockFormat = '12h';

/** The format every time is shown in from now on (Settings sets it; 12-hour by default). */
export function setClockFormat(format: ClockFormat): void {
  currentFormat = format;
}

export function getClockFormat(): ClockFormat {
  return currentFormat;
}

/**
 * "7:00 PM" (or "19:00") from minutes after midnight. 1440, the end of a day, is
 * "12:00 AM" (or "00:00").
 */
export function formatClockMinutes(
  totalMinutes: number,
  format: ClockFormat = currentFormat,
): string {
  const minutes =
    ((Math.round(totalMinutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hour24 = Math.floor(minutes / 60);
  const minute = String(minutes % 60).padStart(2, '0');
  if (format === '24h') return `${String(hour24).padStart(2, '0')}:${minute}`;
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minute} ${hour24 < 12 ? 'AM' : 'PM'}`;
}

/** "7:00 PM" from a 24-hour "19:00" (or "19:00:00"). Anything else is returned as it is. */
export function formatClock(hhmm: string, format: ClockFormat = currentFormat): string {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(hhmm.trim());
  if (!match) return hhmm;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 24 || minutes > 59) return hhmm;
  return formatClockMinutes(hours * 60 + minutes, format);
}

/** "7:00 PM" for an instant, in `timeZone` (the browser's own when left out). */
export function formatClockAt(
  date: Date,
  timeZone?: string,
  format: ClockFormat = currentFormat,
): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    ...(timeZone ? { timeZone } : {}),
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? 0);
  return formatClockMinutes(hour * 60 + minute, format);
}

const TWELVE_HOUR_TIME = /\b(1[0-2]|0?[1-9]):([0-5]\d)\s?(AM|PM)\b/g;

/**
 * Text written by the server ("Thu 26 Nov, 7:00 PM to 8:00 PM") in the chosen format: with
 * 24-hour, every "7:00 PM" becomes "19:00". Times people typed themselves ("See you at
 * 19:00!") are their words and stay as written.
 */
export function formatClocksInText(text: string, format: ClockFormat = currentFormat): string {
  if (format === '12h') return text;
  return text.replace(TWELVE_HOUR_TIME, (_match, hour: string, minute: string, half: string) => {
    const hour12 = Number(hour) % 12;
    return formatClockMinutes((half === 'PM' ? hour12 + 12 : hour12) * 60 + Number(minute), format);
  });
}
