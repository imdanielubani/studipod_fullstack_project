import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { ModerationApi } from './contract';
import { createHttpModerationApi } from './http-moderation-api';

export * from './contract';

let apiPromise: Promise<ModerationApi> | null = null;

async function createModerationApi(): Promise<ModerationApi> {
  // NODE_ENV is inlined at build time, so production bundles drop this branch
  // and never include the mock module.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const { createMockModerationApi } = await import('./mock-moderation-api');
    return createMockModerationApi();
  }
  return createHttpModerationApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The moderation API for this environment (created once per page load). */
export function loadModerationApi(): Promise<ModerationApi> {
  apiPromise ??= createModerationApi().catch((error: unknown) => {
    apiPromise = null;
    throw error;
  });
  return apiPromise;
}
