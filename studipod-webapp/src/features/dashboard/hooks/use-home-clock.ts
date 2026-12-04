import { useSyncExternalStore } from 'react';

const TICK_MS = 30_000;

/**
 * The time the design was drawn at (Thu 26 Nov 2026, 16:45). The server and the first
 * client render use it, so the markup matches; the device clock takes over straight after.
 */
export const DESIGN_NOW = new Date(2026, 10, 26, 16, 45);

function subscribe(onTick: () => void): () => void {
  const timer = window.setInterval(onTick, TICK_MS);
  return () => window.clearInterval(timer);
}

// Rounded to the tick, so the snapshot is stable between ticks.
const getSnapshot = () => Math.floor(Date.now() / TICK_MS) * TICK_MS;
const getServerSnapshot = () => DESIGN_NOW.getTime();

/** The device time, refreshed every 30 seconds (enough for "starts in 8 min"). */
export function useHomeClock(): Date {
  return new Date(useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot));
}
