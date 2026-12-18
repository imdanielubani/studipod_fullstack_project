'use client';

import { useSyncExternalStore } from 'react';

/**
 * The Feed's clock: this device's time, corrected by how far it is from the server's, and a
 * shared tick so "Just now" becomes "1 min ago" and "22h left" counts down without a reload.
 * One timer serves every label on screen, and only while something shows one.
 */

/** Labels are in minutes, so twice a minute keeps them right without much work. */
const TICK_MS = 30_000;
/** Further apart than this is not a clock being wrong: the time is ignored. */
const MAX_SKEW_MS = 6 * 60 * 60 * 1000;

/** How far the server's clock is ahead of this device's (negative when behind). */
let offsetMs = 0;
let current = 0;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

/** The server's time now, as best this device knows it. */
export function serverNow(deviceNow: number = Date.now()): number {
  return deviceNow + offsetMs;
}

function tick(): void {
  current = serverNow();
  listeners.forEach((listener) => listener());
}

/**
 * Learns the server's clock from a time it has just stamped (a post or reel it has just
 * created goes live "now"), so a device whose clock is wrong still says "Just now".
 */
export function noteServerTime(serverIso: string, deviceNow: number = Date.now()): void {
  const serverMs = Date.parse(serverIso);
  if (!Number.isFinite(serverMs) || Math.abs(serverMs - deviceNow) > MAX_SKEW_MS) return;
  offsetMs = serverMs - deviceNow;
  tick();
}

/** Back to the device's own clock (tests). */
export function resetServerClock(): void {
  offsetMs = 0;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!timer) {
    current = serverNow();
    timer = setInterval(tick, TICK_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

/**
 * Fresh when nothing is ticking (the first label on screen), the last tick otherwise. Whole
 * seconds, so React reading it twice in one render gets the same value.
 */
function snapshot(): number {
  if (!timer || !current) current = Math.floor(serverNow() / 1000) * 1000;
  return current;
}
const serverSnapshot = () => null;

/** The server's time, updated twice a minute; null while rendering on the server. */
export function useFeedNow(): number | null {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
