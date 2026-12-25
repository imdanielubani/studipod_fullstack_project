import { getApiBaseUrl } from '@/config/env';

import { ApiError } from '@/lib/api/api-error';

import { HELP_ERROR_CODES, type HelpApi } from './contract';
import { createHttpHelpApi } from './http-help-api';

export * from './contract';

let apiPromise: Promise<HelpApi> | null = null;

async function createHelpApi(): Promise<HelpApi> {
  // NODE_ENV is inlined at build time, so production bundles never include the sample.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const { createMockHelpApi } = await import('./mock-help-api');
    return createMockHelpApi();
  }
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it).
    baseUrl = null;
  }
  return baseUrl ? createHttpHelpApi(baseUrl) : createUnavailableHelpApi();
}

/** For builds without an API URL: the pages show their error state. */
function createUnavailableHelpApi(): HelpApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: HELP_ERROR_CODES.unavailable,
        message: 'The Help centre is not available right now.',
      }),
    );
  return {
    topics: unavailable,
    article: unavailable,
    search: unavailable,
    feedback: unavailable,
    sendFeedback: unavailable,
  };
}

/** The Help centre API for this environment (created once per page load). */
export function loadHelpApi(): Promise<HelpApi> {
  apiPromise ??= createHelpApi().catch((error: unknown) => {
    apiPromise = null;
    throw error;
  });
  return apiPromise;
}
