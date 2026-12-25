import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { AdminBellApi } from './contract';
import { createHttpAdminBellApi } from './http-admin-bell-api';

export * from './contract';

let bellApiPromise: Promise<AdminBellApi> | null = null;

async function createAdminBellApi(): Promise<AdminBellApi> {
  // NODE_ENV is inlined at build time, so production bundles never include the mock.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const { createMockAdminBellApi } = await import('./mock-admin-bell-api');
    return createMockAdminBellApi();
  }
  return createHttpAdminBellApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The bell API for this environment (created once per page load). */
export function loadAdminBellApi(): Promise<AdminBellApi> {
  bellApiPromise ??= createAdminBellApi().catch((error: unknown) => {
    bellApiPromise = null;
    throw error;
  });
  return bellApiPromise;
}
