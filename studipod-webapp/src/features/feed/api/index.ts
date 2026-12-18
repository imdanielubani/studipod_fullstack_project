import { getApiBaseUrl } from '@/config/env';
import { sessionsSource, type SessionsSource } from '@/features/sessions/api';
import { ApiError } from '@/lib/api/api-error';

import { FEED_ERROR_CODES, type FeedApi } from './contract';
import { createHttpFeedApi } from './http-feed-api';

export * from './contract';

/**
 * Where the Feed gets its posts. `http` is studipod-backend; `sample` (development and tests
 * without an API) and `mock` run on the built-in sample in lib/sample-feed.ts; `unavailable`
 * is a production build without an API URL.
 */
export type FeedSource = SessionsSource;

export function feedSource(): FeedSource {
  return sessionsSource();
}

/** The Feed reads and writes studipod-backend (not the sample). */
export function isFeedLive(): boolean {
  const source = feedSource();
  return source === 'http' || source === 'unavailable';
}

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
    baseUrl = feedSource() === 'http' ? getApiBaseUrl() : null;
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it): fail closed.
    baseUrl = null;
  }
  feedApi = baseUrl ? createHttpFeedApi(baseUrl) : unavailableFeedApi();
  return feedApi;
}
