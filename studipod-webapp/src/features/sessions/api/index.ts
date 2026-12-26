import { getApiBaseUrl } from '@/config/env';
import { ApiError } from '@/lib/api/api-error';

import { SESSIONS_ERROR_CODES, type SessionsApi } from './contract';
import { createHttpSessionsApi } from './http-sessions-api';

export * from './contract';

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
