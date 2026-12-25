import { getPublicEnv } from '@/config/env';
import { createHttpClient } from '@/services/http/http-client';

import type { FeedApi } from './contract';
import { createHttpFeedApi } from './http-feed-api';

export * from './contract';

let apiPromise: Promise<FeedApi> | null = null;

async function createFeedApi(): Promise<FeedApi> {
  return createHttpFeedApi(createHttpClient(getPublicEnv().NEXT_PUBLIC_API_URL));
}

/** The Feed API for this environment (created once per page load). */
export function loadFeedApi(): Promise<FeedApi> {
  apiPromise ??= createFeedApi().catch((error: unknown) => {
    apiPromise = null;
    throw error;
  });
  return apiPromise;
}
