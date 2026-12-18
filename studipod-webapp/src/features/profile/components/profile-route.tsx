'use client';

import { useRouteSearchParams } from '@/hooks/use-route-search-params';

import { parseProfilePreview } from '@/features/feed/components/profile/profile-preview';

import { ProfilePage } from './profile-page';

/** `/profile?preview=`, read in the browser so the page is static. */
export function ProfileRoute() {
  const preview = parseProfilePreview(useRouteSearchParams().preview);
  // Keyed so switching ?preview= starts that state fresh.
  return <ProfilePage key={preview} preview={preview} />;
}
