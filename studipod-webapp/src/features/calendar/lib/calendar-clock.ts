import { addDays, daysBetween, type IsoDate } from './calendar-dates';

/**
 * The calendar's "now": the device's date and time, moving on every half minute, so Today and
 * the red now-line are always right.
 *
 * The sample sessions were written for Thursday 26 November 2026 at 16:45. Until the backend
 * is connected they are moved by the days between that date and today, so this week always
 * has sessions to show. The server, and the browser's first render, use the sample time so the
 * page hydrates without a mismatch; the device's time takes over straight after.
 * Plain code (no React) so server routes can import the sample data; useClock is the hook.
 */
export const SAMPLE_TODAY: IsoDate = '2026-11-26';
const SAMPLE_MINUTES = 16 * 60 + 45;
const TICK_MS = 30_000;

export type Clock = { readonly today: IsoDate; readonly minutes: number };

/** What the server renders, and the browser's first render. */
export const SAMPLE_CLOCK: Clock = { today: SAMPLE_TODAY, minutes: SAMPLE_MINUTES };

let current: Clock = SAMPLE_CLOCK;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** The device's local date and time of day. */
function readDevice(): Clock {
  const now = new Date();
  return {
    today: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    minutes: now.getHours() * 60 + now.getMinutes(),
  };
}

function tick(): void {
  const next = readDevice();
  if (next.today === current.today && next.minutes === current.minutes) return;
  current = next;
  for (const listener of listeners) listener();
}

/** For useClock: hears every change of date or minute while anyone listens. */
export function subscribeClock(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) timer = setInterval(tick, TICK_MS);
  tick();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

export function clockNow(): Clock {
  return current;
}

export function today(): IsoDate {
  return current.today;
}

/** Minutes after midnight, now. */
export function nowMinutes(): number {
  return current.minutes;
}

/** A sample date moved so the sample week lands on this week. */
export function fromSample(date: IsoDate): IsoDate {
  return addDays(date, daysBetween(SAMPLE_TODAY, current.today));
}
