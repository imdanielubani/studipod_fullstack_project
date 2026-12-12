import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { MatchingApi } from './contract';
import { createHttpMatchingApi } from './http-matching-api';

export * from './contract';

let apiPromise: Promise<MatchingApi> | null = null;

async function createMatchingApi(): Promise<MatchingApi> {
  // NODE_ENV is inlined at build time, so production bundles drop this branch
  // and never include the mock module.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const { createMockMatchingApi } = await import('./mock-matching-api');
    return createMockMatchingApi();
  }
  return createHttpMatchingApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The matching API for this environment (created once per page load). */
export function loadMatchingApi(): Promise<MatchingApi> {
  apiPromise ??= createMatchingApi().catch((error: unknown) => {
    apiPromise = null;
    throw error;
  });
  return apiPromise;
}
