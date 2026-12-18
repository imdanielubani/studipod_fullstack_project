import { getApiBaseUrl } from '@/config/env';
import { ApiError } from '@/lib/api/api-error';

import type { CollectionsApi } from './collections-contract';
import { FEED_ERROR_CODES } from './contract';
import { createHttpCollectionsApi } from './http-collections-api';
import { feedSource } from './index';
import { createMockCollectionsApi } from './mock-collections-api';

export * from './collections-contract';

function unavailableCollectionsApi(): CollectionsApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: FEED_ERROR_CODES.unavailable,
        message: 'Collections are not available yet.',
      }),
    );
  return new Proxy({} as CollectionsApi, { get: () => unavailable });
}

let collectionsApi: CollectionsApi | null = null;

/**
 * Collections for this environment: studipod-backend with an API URL, an empty in-memory
 * mock in development without one (the profile row shows the sample's collections there),
 * and unavailable in a production build without an API URL.
 */
export function getCollectionsApi(): CollectionsApi {
  if (collectionsApi) return collectionsApi;
  const source = feedSource();
  if (source === 'http') {
    try {
      const baseUrl = getApiBaseUrl();
      collectionsApi = baseUrl ? createHttpCollectionsApi(baseUrl) : unavailableCollectionsApi();
    } catch {
      // A malformed API URL is a build mistake (next build also refuses it): fail closed.
      collectionsApi = unavailableCollectionsApi();
    }
  } else if (source === 'unavailable') {
    collectionsApi = unavailableCollectionsApi();
  } else {
    collectionsApi = createMockCollectionsApi({ meId: 'me' });
  }
  return collectionsApi;
}
