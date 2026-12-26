import { getApiBaseUrl } from '@/config/env';
import { ApiError } from '@/lib/api/api-error';

import { FEED_ERROR_CODES, type FeedApi } from './contract';
import { createHttpFeedApi } from './http-feed-api';

export * from './contract';

function unavailableFeedApi(): FeedApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: FEED_ERROR_CODES.unavailable,
        message: 'The Feed is not available yet.',
      }),
    );
  return new Proxy({} as FeedApi, { get: () => unavailable });
}

let feedApi: FeedApi | null = null;

/** The Feed API for this environment (created once per page load). */
export function getFeedApi(): FeedApi {
  if (feedApi) return feedApi;
  let baseUrl: string | null = null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it): fail closed.
    baseUrl = null;
  }
  feedApi = baseUrl ? createHttpFeedApi(baseUrl) : unavailableFeedApi();
  return feedApi;
}
