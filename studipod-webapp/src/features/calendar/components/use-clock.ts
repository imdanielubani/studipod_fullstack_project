'use client';

import { useSyncExternalStore } from 'react';

import { clockNow, SAMPLE_CLOCK, subscribeClock, type Clock } from '../lib/calendar-clock';

/** Re-renders the caller when the date or minute changes (see calendar-clock). */
export function useClock(): Clock {
  return useSyncExternalStore(subscribeClock, clockNow, () => SAMPLE_CLOCK);
}
