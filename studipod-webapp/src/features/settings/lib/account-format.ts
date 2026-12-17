import { formatClockMinutes } from '@/lib/utilities/clock';

import { formatDay } from './sample-settings';

// How Settings words account times and sizes: "today 8:12 AM", "yesterday", "Mon 23 Nov";
// "48 KB", "4.2 MB".

const BYTES_PER_KB = 1024;
const BYTES_PER_MB = BYTES_PER_KB * 1024;

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** "8:12 AM" on the device clock. */
export function clock(date: Date): string {
  return formatClockMinutes(date.getHours() * 60 + date.getMinutes());
}

/** A recent moment as the device list words it: "today 8:12 AM", "yesterday", "Mon 23 Nov". */
export function formatWhen(
  iso: string,
  now: Date = new Date(),
): { kind: 'today' | 'yesterday' | 'day'; text: string } {
  const date = new Date(iso);
  if (sameDay(date, now)) return { kind: 'today', text: clock(date) };
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return { kind: 'yesterday', text: '' };
  const withYear = date.getFullYear() !== now.getFullYear();
  return { kind: 'day', text: formatDay(date, { withYear }) };
}

/** "48 KB", "4.2 MB"; never "0 KB" for a file that exists. */
export function formatBytes(bytes: number): string {
  if (bytes >= BYTES_PER_MB) return `${(bytes / BYTES_PER_MB).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / BYTES_PER_KB))} KB`;
}

/** "London, GB" becomes "London"; a country on its own is shown as its name. */
export function placeOf(location: string | null): string | null {
  if (!location) return null;
  const [city, country] = location.split(',').map((part) => part.trim());
  if (city && country) return city;
  if (city && /^[A-Z]{2}$/.test(city)) {
    try {
      return new Intl.DisplayNames(['en-GB'], { type: 'region' }).of(city) ?? city;
    } catch {
      return city;
    }
  }
  return city || null;
}
