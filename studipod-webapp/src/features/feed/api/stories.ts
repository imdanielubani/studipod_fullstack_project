import { getApiBaseUrl } from '@/config/env';
import { ApiError } from '@/lib/api/api-error';

import { FEED_ERROR_CODES } from './contract';
import { createHttpStoriesApi } from './http-stories-api';
import { feedSource } from './index';
import { createSampleStoriesApi } from './sample-stories-api';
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

/**
 * Stories for this environment: studipod-backend with an API URL, the in-memory sample in
 * development and tests without one, and unavailable in a production build without an API URL.
 */
export function getStoriesApi(): StoriesApi {
  if (storiesApi) return storiesApi;
  const source = feedSource();
  if (source === 'http') {
    try {
      const baseUrl = getApiBaseUrl();
      storiesApi = baseUrl ? createHttpStoriesApi(baseUrl) : unavailableStoriesApi();
    } catch {
      storiesApi = unavailableStoriesApi();
    }
  } else if (source === 'unavailable') {
    storiesApi = unavailableStoriesApi();
  } else {
    storiesApi = createSampleStoriesApi();
  }
  return storiesApi;
}

/** Tests only: start again with a fresh API (a new sample, or after changing the source). */
export function resetStoriesApi(api: StoriesApi | null = null): void {
  storiesApi = api;
}
