'use client';

import { useQuery } from '@tanstack/react-query';

import { loadDashboardApi } from './index';

export const dashboardKeys = {
  overview: ['dashboard', 'overview'] as const,
};

/** How often the overview refreshes while it is open. */
export const DASHBOARD_REFRESH_MS = 60_000;

/** Dashboard › Overview. Keeps the last numbers on screen if a refresh fails. */
export function useDashboardOverview(enabled: boolean) {
  return useQuery({
    queryKey: dashboardKeys.overview,
    queryFn: async () => (await loadDashboardApi()).getOverview(),
    enabled,
    refetchInterval: DASHBOARD_REFRESH_MS,
  });
}
