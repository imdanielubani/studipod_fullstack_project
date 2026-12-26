'use client';

import { useSyncExternalStore } from 'react';

import { useSharedProgress } from './use-own-profile';

/** Used before the browser is known (the server's render) and if it names no zone. */
const FALLBACK_TIMEZONE = 'UTC';

const noSubscribe = () => () => undefined;

/** The device's own time zone, for when no region is saved yet. */
export function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || FALLBACK_TIMEZONE;
  } catch {
    return FALLBACK_TIMEZONE;
  }
}

/**
 * The time zone the candidate's times follow: the one saved with their region in
 * Location & timezone (the same onboarding answers Settings › Location reads). While that
 * loads, or if no region is saved, the device's own zone.
 */
export function useSavedTimezone(): string {
  const progress = useSharedProgress();
  const device = useSyncExternalStore(noSubscribe, deviceTimezone, () => FALLBACK_TIMEZONE);
  return progress?.answers.location?.timezone ?? device;
}
