'use client';

import { useRouteSearchParams } from '@/hooks/use-route-search-params';

import { parseHomePreview } from '../lib/sample-home';
import { HomeDashboard } from './home-dashboard';

/** `/home`, reading `?preview=` in the browser so the page is static. Wrap in <Suspense>. */
export function HomeRoute() {
  const preview = parseHomePreview(useRouteSearchParams().preview);
  // Keyed so switching ?preview= starts that state fresh.
  return <HomeDashboard key={preview} preview={preview} />;
}
