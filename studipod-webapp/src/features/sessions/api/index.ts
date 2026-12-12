import { getApiBaseUrl } from '@/config/env';
import { ApiError } from '@/lib/api/api-error';

import { SESSIONS_ERROR_CODES, type SessionsApi } from './contract';
import { createHttpSessionsApi } from './http-sessions-api';

export * from './contract';

/**
 * Where Sessions, Calendar and Home get their sessions:
 * - `mock`: the in-memory API (development with NEXT_PUBLIC_AUTH_MOCK=true),
 * - `http`: studipod-backend at NEXT_PUBLIC_API_URL,
 * - `unavailable`: a production build without an API URL (every call fails),
 * - `sample`: development and tests without an API, using the built-in sample.
 */
export type SessionsSource = 'mock' | 'http' | 'unavailable' | 'sample';

export function sessionsSource(): SessionsSource {
  // NODE_ENV is inlined at build time, so production bundles never use the mock or sample.
  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') return 'mock';
  if (process.env.NEXT_PUBLIC_API_URL) return 'http';
  return isProduction ? 'unavailable' : 'sample';
}

let sessionsApiPromise: Promise<SessionsApi> | null = null;

/** For builds without an API URL: every call reports Sessions as unavailable. */
export function createUnavailableSessionsApi(): SessionsApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: SESSIONS_ERROR_CODES.unavailable,
        message: 'Sessions are not available yet.',
      }),
    );
  return {
    overview: unavailable,
    get: unavailable,
    freeTimes: unavailable,
    create: unavailable,
    accept: unavailable,
    decline: unavailable,
    newTime: unavailable,
    withdraw: unavailable,
    cancel: unavailable,
    markNoShow: unavailable,
    dispute: unavailable,
  };
}

async function createSessionsApi(): Promise<SessionsApi> {
  if (sessionsSource() === 'mock') {
    const { createMockSessionsApi } = await import('./mock-sessions-api');
    return createMockSessionsApi();
  }
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it): fail closed.
    baseUrl = null;
  }
  return baseUrl ? createHttpSessionsApi(baseUrl) : createUnavailableSessionsApi();
}

/** The Sessions API for this environment (created once per page load). */
export function loadSessionsApi(): Promise<SessionsApi> {
  sessionsApiPromise ??= createSessionsApi().catch((error: unknown) => {
    sessionsApiPromise = null;
    throw error;
  });
  return sessionsApiPromise;
}
