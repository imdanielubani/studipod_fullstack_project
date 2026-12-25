import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { ResourcesApi } from './contract';
import { createHttpResourcesApi } from './http-resources-api';

export * from './contract';

let resourcesApiPromise: Promise<ResourcesApi> | null = null;

async function createResourcesApi(): Promise<ResourcesApi> {
  // NODE_ENV is inlined at build time, so production bundles drop this branch
  // and never include the mock module.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const { createMockResourcesApi } = await import('./mock-resources-api');
    return createMockResourcesApi();
  }
  return createHttpResourcesApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The Resource library API for this environment (created once per page load). */
export function loadResourcesApi(): Promise<ResourcesApi> {
  resourcesApiPromise ??= createResourcesApi().catch((error: unknown) => {
    resourcesApiPromise = null;
    throw error;
  });
  return resourcesApiPromise;
}
