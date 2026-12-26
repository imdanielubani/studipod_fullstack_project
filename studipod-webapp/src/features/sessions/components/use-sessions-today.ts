'use client';

import { useLayoutEffect } from 'react';

import { useClock } from '@/features/calendar/components/use-clock';
import type { Clock } from '@/features/calendar/lib/calendar-clock';

import { useSessionsStore } from '../lib/sessions-store';

/**
 * The device's date and time, with the loaded sessions mapped onto today before the screen
 * paints. Screens that show sessions call this once at the top.
 */
export function useSessionsToday(): Clock {
  const clock = useClock();
  const moveTo = useSessionsStore((state) => state.moveTo);
  useLayoutEffect(() => {
    moveTo(clock.today);
  }, [clock.today, moveTo]);
  return clock;
}
