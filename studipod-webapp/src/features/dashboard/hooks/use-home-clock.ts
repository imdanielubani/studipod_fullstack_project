import { useClock } from '@/features/calendar/components/use-clock';
import { HYDRATION_CLOCK, type Clock } from '@/features/calendar/lib/calendar-clock';

/** A clock reading as a local Date: "2026-11-26" at 1005 minutes is 26 Nov, 16:45. */
export function dateOfClock({ today, minutes }: Clock): Date {
  const [year = 0, month = 1, day = 1] = today.split('-').map(Number);
  return new Date(year, month - 1, day, Math.floor(minutes / 60), minutes % 60);
}

/**
 * The time the design was drawn at (Thu 26 Nov 2026, 16:45). The server and the first
 * client render use it, so the markup matches; the device clock takes over straight after.
 */
export const DESIGN_NOW = dateOfClock(HYDRATION_CLOCK);

/** The device time to the minute: the same clock as Calendar and Sessions. */
export function useHomeClock(): Date {
  return dateOfClock(useClock());
}
