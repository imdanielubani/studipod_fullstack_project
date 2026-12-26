'use client';

import { ProfilePage } from './profile-page';

/** `/profile`, read in the browser so the page is static. */
export function ProfileRoute() {
  return <ProfilePage />;
}
