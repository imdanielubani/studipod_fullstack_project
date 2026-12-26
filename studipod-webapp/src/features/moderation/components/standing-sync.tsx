'use client';

import { useStandingRealtime } from '../hooks/use-moderation';

/** Mounted once by the app frame: standing events refresh the decision banner. */
export function StandingSync() {
  useStandingRealtime();
  return null;
}
