'use client';

import { useRouteSearchParams } from '@/hooks/use-route-search-params';

import { parseTab } from '../lib/partners-routes';
import { FindPartners } from './find-partners';

/** `/partners?tab=`, read in the browser so the page is static. */
export function PartnersRoute() {
  const { tab } = useRouteSearchParams();
  const initialTab = parseTab(tab);
  // Keyed so a navigation to another ?tab= starts afresh.
  return <FindPartners key={initialTab} initialTab={initialTab} />;
}
