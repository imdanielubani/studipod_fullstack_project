'use client';

import { useRouteSearchParams } from '@/hooks/use-route-search-params';

import { parseGroupsTab } from '../lib/groups-tab';
import { GroupsPage } from './groups-page';

/** `/groups?tab=`, read in the browser so the page is static. Wrap in <Suspense>. */
export function GroupsRoute() {
  const initialTab = parseGroupsTab(useRouteSearchParams().tab);
  // Keyed so a navigation to another ?tab= (a notification) starts on that tab.
  return <GroupsPage key={initialTab} initialTab={initialTab} />;
}
