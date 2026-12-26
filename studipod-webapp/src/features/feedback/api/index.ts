import { getApiBaseUrl } from '@/config/env';
import { ApiError } from '@/lib/api/api-error';

import { FEEDBACK_ERROR_CODES, type FeedbackApi } from './contract';
import { createHttpFeedbackApi } from './http-feedback-api';

export * from './contract';

/** For builds without an API URL: every call reports feedback as unavailable. */
export function createUnavailableFeedbackApi(): FeedbackApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: FEEDBACK_ERROR_CODES.serviceUnavailable,
        message: 'Feedback is not available yet.',
      }),
    );
  return { get: unavailable, give: unavailable, edit: unavailable };
}

async function createFeedbackApi(): Promise<FeedbackApi> {
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it): fail closed.
    baseUrl = null;
  }
  return baseUrl ? createHttpFeedbackApi(baseUrl) : createUnavailableFeedbackApi();
}

let feedbackApiPromise: Promise<FeedbackApi> | null = null;

/** The Feedback API for this environment (created once per page load). */
export function loadFeedbackApi(): Promise<FeedbackApi> {
  feedbackApiPromise ??= createFeedbackApi().catch((error: unknown) => {
    feedbackApiPromise = null;
    throw error;
  });
  return feedbackApiPromise;
}
