'use client';

import { useSyncExternalStore } from 'react';

import { findCountry, findRegion } from '../lib/sample-settings';
import { useSettingsStore } from '../lib/settings-store';

import { isLiveProfile, useSharedProgress } from './use-own-profile';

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
 * loads, or if no region is saved, the device's own zone. The built-in sample keeps its
 * own region.
 */
export function useSavedTimezone(): string {
  const sample = useSettingsStore((state) => state.location);
  const progress = useSharedProgress();
  const device = useSyncExternalStore(noSubscribe, deviceTimezone, () => FALLBACK_TIMEZONE);
  if (!isLiveProfile())
    return findRegion(findCountry(sample.countryCode), sample.regionId).timezone;
  return progress?.answers.location?.timezone ?? device;
}
