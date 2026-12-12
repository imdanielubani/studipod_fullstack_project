'use client';

import { HAS_MODERATION, useStandingRealtime } from '../hooks/use-moderation';

/** Mounted once by the app frame: standing events refresh the decision banner. */
export function StandingSync() {
  return HAS_MODERATION ? <LiveStandingSync /> : null;
}

function LiveStandingSync() {
  useStandingRealtime();
  return null;
}
