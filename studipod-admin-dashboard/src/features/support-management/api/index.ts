import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { SupportApi } from './contract';
import { createHttpSupportApi } from './http-support-api';

export * from './contract';

let supportApiPromise: Promise<SupportApi> | null = null;

async function createSupportApi(): Promise<SupportApi> {
  // NODE_ENV is inlined at build time, so production bundles drop this branch
  // and never include the mock module.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const { createMockSupportApi } = await import('./mock-support-api');
    return createMockSupportApi();
  }
  return createHttpSupportApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The support tickets API for this environment (created once per page load). */
export function loadSupportApi(): Promise<SupportApi> {
  supportApiPromise ??= createSupportApi().catch((error: unknown) => {
    supportApiPromise = null;
    throw error;
  });
  return supportApiPromise;
}
