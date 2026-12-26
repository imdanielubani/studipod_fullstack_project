import { getApiBaseUrl } from '@/config/env';
import { ApiError } from '@/lib/api/api-error';

import type { CollectionsApi } from './collections-contract';
import { FEED_ERROR_CODES } from './contract';
import { createHttpCollectionsApi } from './http-collections-api';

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

/** Collections from studipod-backend; unavailable in a build without an API URL. */
export function getCollectionsApi(): CollectionsApi {
  if (collectionsApi) return collectionsApi;
  try {
    const baseUrl = getApiBaseUrl();
    collectionsApi = baseUrl ? createHttpCollectionsApi(baseUrl) : unavailableCollectionsApi();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it): fail closed.
    collectionsApi = unavailableCollectionsApi();
  }
  return collectionsApi;
}
