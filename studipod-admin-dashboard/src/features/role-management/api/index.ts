import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { RolesApi } from './contract';
import { createHttpRolesApi } from './http-roles-api';

export * from './contract';

let rolesApiPromise: Promise<RolesApi> | null = null;

async function createRolesApi(): Promise<RolesApi> {
  // NODE_ENV is inlined at build time, so production bundles drop this branch
  // and never include the mock module.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const { createMockRolesApi } = await import('./mock-roles-api');
    return createMockRolesApi();
  }
  return createHttpRolesApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The roles API for this environment (created once per page load). */
export function loadRolesApi(): Promise<RolesApi> {
  rolesApiPromise ??= createRolesApi().catch((error: unknown) => {
    rolesApiPromise = null;
    throw error;
  });
  return rolesApiPromise;
}
