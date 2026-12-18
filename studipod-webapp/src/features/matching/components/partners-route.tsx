'use client';

import { useRouteSearchParams } from '@/hooks/use-route-search-params';

import { parsePreview, parseTab } from '../lib/partners-routes';
import { FindPartners } from './find-partners';

/** `/partners?tab=&preview=`, read in the browser so the page is static. */
export function PartnersRoute() {
  const { preview, tab } = useRouteSearchParams();
  // `?preview=` picks a design state in development mock mode (see mock-partners-api.ts).
  const state = parsePreview(preview);
  const initialTab = parseTab(tab);
  // Keyed so a navigation to another ?preview= or ?tab= starts afresh.
  return <FindPartners key={`${state}-${initialTab}`} initialTab={initialTab} />;
}
