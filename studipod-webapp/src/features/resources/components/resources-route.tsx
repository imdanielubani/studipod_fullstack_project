'use client';

import { useRouteSearchParams } from '@/hooks/use-route-search-params';

import { parseResourcesTab, ResourcesPage } from './resources-page';

const firstValue = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

/** `/resources?tab=`, read in the browser so the page is static. Wrap in <Suspense>. */
export function ResourcesRoute() {
  const initialTab = parseResourcesTab(firstValue(useRouteSearchParams().tab));
  return <ResourcesPage key={initialTab} initialTab={initialTab} />;
}
