import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { DashboardApi } from './contract';
import { createHttpDashboardApi } from './http-dashboard-api';

export * from './contract';

let dashboardApiPromise: Promise<DashboardApi> | null = null;

async function createDashboardApi(): Promise<DashboardApi> {
  // NODE_ENV is inlined at build time, so production bundles never include the mock.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const { createMockDashboardApi } = await import('./mock-dashboard-api');
    return createMockDashboardApi();
  }
  return createHttpDashboardApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The dashboard API for this environment (created once per page load). */
export function loadDashboardApi(): Promise<DashboardApi> {
  dashboardApiPromise ??= createDashboardApi().catch((error: unknown) => {
    dashboardApiPromise = null;
    throw error;
  });
  return dashboardApiPromise;
}
