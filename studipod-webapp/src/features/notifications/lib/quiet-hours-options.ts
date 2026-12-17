import type { SelectOption } from '@/components/ui/select-field';
import { formatClock } from '@/lib/utilities/clock';

const STEP_MINUTES = 30;
const MINUTES_PER_DAY = 24 * 60;

function toValue(totalMinutes: number): string {
  const hours = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const minutes = String(totalMinutes % 60).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/** Every half hour of the day as the API stores it: "00:00", "00:30" … "23:30". */
export const QUIET_HOUR_TIMES: readonly string[] = Array.from(
  { length: MINUTES_PER_DAY / STEP_MINUTES },
  (_, index) => toValue(index * STEP_MINUTES),
);

/**
 * The quiet hours choices: every half hour, read as "10:00 PM" and saved as "22:00". A saved
 * time off the half hour ("06:45") stays in the list, in order, so editing never loses it.
 */
export function quietHourOptions(saved: readonly string[] = []): SelectOption[] {
  const extras = saved.filter((value) => value !== '' && !QUIET_HOUR_TIMES.includes(value));
  const values = [...new Set([...QUIET_HOUR_TIMES, ...extras])].sort();
  return values.map((value) => ({ value, label: formatClock(value) }));
}
