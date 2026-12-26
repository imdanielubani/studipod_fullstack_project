'use client';

import { useRouteSearchParams } from '@/hooks/use-route-search-params';

import { HomeDashboard } from './home-dashboard';

/**
 * `/home`, reading `?tour=again` in the browser so the page is static (Help › "Take the tour
 * again" replays the welcome and tour). Wrap in <Suspense>.
 */
export function HomeRoute() {
  const isTourReplay = useRouteSearchParams().tour === 'again';
  // Keyed so asking for the tour again starts it fresh.
  return <HomeDashboard key={String(isTourReplay)} isTourReplay={isTourReplay} />;
}
