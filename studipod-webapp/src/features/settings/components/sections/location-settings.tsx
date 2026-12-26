'use client';

import { LiveLocationSettings } from './location-settings-live';

/**
 * Location & timezone (design "Settings — location & timezone"): country, then state or
 * region. The timezone follows the region and can't be picked by hand (a region with
 * several, like Florida, offers its own). The place is the candidate's onboarding location
 * answer (`LiveLocationSettings`).
 */
export function LocationSettings() {
  return <LiveLocationSettings />;
}
