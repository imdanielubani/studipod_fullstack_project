import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { ModerationApi } from './contract';
import { createHttpModerationApi } from './http-moderation-api';

export * from './contract';

let apiPromise: Promise<ModerationApi> | null = null;

async function createModerationApi(): Promise<ModerationApi> {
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
