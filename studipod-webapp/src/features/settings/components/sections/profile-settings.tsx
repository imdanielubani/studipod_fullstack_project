'use client';

import { LiveProfileSettings } from './profile-settings-live';

/**
 * Profile (design "Settings — profile"): how complete the card is, the photo, then what
 * partners see and match on. Everything is read from and saved to the candidate's
 * onboarding answers (`LiveProfileSettings`).
 */
export function ProfileSettings() {
  return <LiveProfileSettings />;
}
