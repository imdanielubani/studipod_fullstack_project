import type { IsoDate } from './calendar-dates';

/**
 * The calendar's "now": the device's date and time, moving on every half minute, so Today and
 * the red now-line are always right.
 *
 * The server, and the browser's first render, use one fixed time so the page hydrates without
 * a mismatch; the device's time takes over straight after. Plain code (no React) so server
 * routes can import it; useClock is the hook.
 */
export const HYDRATION_TODAY: IsoDate = '2026-11-26';
const HYDRATION_MINUTES = 16 * 60 + 45;
const TICK_MS = 30_000;

export type Clock = { readonly today: IsoDate; readonly minutes: number };

/** What the server renders, and the browser's first render. */
export const HYDRATION_CLOCK: Clock = { today: HYDRATION_TODAY, minutes: HYDRATION_MINUTES };

let current: Clock = HYDRATION_CLOCK;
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
