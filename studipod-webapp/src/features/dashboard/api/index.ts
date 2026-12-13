import { getApiBaseUrl } from '@/config/env';
import { sessionsSource } from '@/features/sessions/api';
import { ApiError } from '@/lib/api/api-error';

import { HOME_ERROR_CODES, type HomeApi } from './contract';
import { createHttpHomeApi } from './http-home-api';

export * from './contract';

let homeApiPromise: Promise<HomeApi> | null = null;

/** For builds without an API URL: Home's figures are unavailable. */
export function createUnavailableHomeApi(): HomeApi {
  return {
    summary: () =>
      Promise.reject(
        new ApiError({
          status: 503,
          code: HOME_ERROR_CODES.unavailable,
          message: 'Home is not available yet.',
        }),
      ),
  };
}

async function createHomeApi(): Promise<HomeApi> {
  // Same rules as Sessions. NODE_ENV is inlined at build time: production never has the mock.
  if (sessionsSource() === 'mock') {
    const { createMockHomeApi } = await import('./mock-home-api');
    return createMockHomeApi();
  }
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it): fail closed.
    baseUrl = null;
  }
  return baseUrl ? createHttpHomeApi(baseUrl) : createUnavailableHomeApi();
}

/** The Home API for this environment (created once per page load). */
export function loadHomeApi(): Promise<HomeApi> {
  homeApiPromise ??= createHomeApi().catch((error: unknown) => {
    homeApiPromise = null;
    throw error;
  });
  return homeApiPromise;
}
