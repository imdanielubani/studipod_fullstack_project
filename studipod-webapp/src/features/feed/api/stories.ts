import { getApiBaseUrl } from '@/config/env';
import { ApiError } from '@/lib/api/api-error';

import { FEED_ERROR_CODES } from './contract';
import { createHttpStoriesApi } from './http-stories-api';
import type { StoriesApi } from './stories-contract';

export * from './stories-contract';

function unavailableStoriesApi(): StoriesApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: FEED_ERROR_CODES.unavailable,
        message: 'Stories are not available yet.',
      }),
    );
  return new Proxy({} as StoriesApi, { get: () => unavailable });
}

let storiesApi: StoriesApi | null = null;

/** Stories from studipod-backend; unavailable in a build without an API URL. */
export function getStoriesApi(): StoriesApi {
  if (storiesApi) return storiesApi;
  try {
    const baseUrl = getApiBaseUrl();
    storiesApi = baseUrl ? createHttpStoriesApi(baseUrl) : unavailableStoriesApi();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it): fail closed.
    storiesApi = unavailableStoriesApi();
  }
  return storiesApi;
}

/** Tests only: start again with a fresh API (or with a test double). */
export function resetStoriesApi(api: StoriesApi | null = null): void {
  storiesApi = api;
}
