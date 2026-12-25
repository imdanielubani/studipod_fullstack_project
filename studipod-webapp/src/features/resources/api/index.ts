import { getApiBaseUrl } from '@/config/env';
import { sessionsSource, type SessionsSource } from '@/features/sessions/api';
import { ApiError } from '@/lib/api/api-error';

import { RESOURCE_ERROR_CODES, type ResourcesApi } from './contract';
import { createHttpResourcesApi } from './http-resources-api';

export * from './contract';

/**
 * Same rules as Groups and Sessions: `mock` (development with NEXT_PUBLIC_AUTH_MOCK=true),
 * `http` (NEXT_PUBLIC_API_URL), `unavailable` (a production build without an API) or
 * `sample` (development and tests without an API: built-in resources, answering at once).
 */
export type ResourcesSource = SessionsSource;

let resourcesApiPromise: Promise<ResourcesApi> | null = null;

/** For builds without an API URL: every call reports the library as unavailable. */
export function createUnavailableResourcesApi(): ResourcesApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: RESOURCE_ERROR_CODES.unavailable,
        message: 'The Resource library is not available yet.',
      }),
    );
  return {
    list: unavailable,
    options: unavailable,
    mine: unavailable,
    detail: unavailable,
    startUpload: unavailable,
    putFile: unavailable,
    create: unavailable,
    update: unavailable,
    remove: unavailable,
    download: unavailable,
    report: unavailable,
  };
}

async function createResourcesApi(): Promise<ResourcesApi> {
  const source = sessionsSource();
  // NODE_ENV is inlined at build time: production bundles never reach the mock or sample.
  if (source === 'mock' || source === 'sample') {
    const { createMockResourcesApi } = await import('./mock-resources-api');
    return createMockResourcesApi({ latencyMs: source === 'mock' ? 300 : 0 });
  }
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it): fail closed.
    baseUrl = null;
  }
  return baseUrl ? createHttpResourcesApi(baseUrl) : createUnavailableResourcesApi();
}

/** The Resource library API for this environment (created once per page load). */
export function loadResourcesApi(): Promise<ResourcesApi> {
  resourcesApiPromise ??= createResourcesApi().catch((error: unknown) => {
    resourcesApiPromise = null;
    throw error;
  });
  return resourcesApiPromise;
}
