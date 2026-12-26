import { getApiBaseUrl } from '@/config/env';
import { ApiError } from '@/lib/api/api-error';

import { MODERATION_ERROR_CODES, type ModerationApi } from './contract';
import { createHttpModerationApi } from './http-moderation-api';

export * from './contract';

let moderationApiPromise: Promise<ModerationApi> | null = null;

/** For builds without an API URL: every call reports Moderation as unavailable. */
export function createUnavailableModerationApi(): ModerationApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: MODERATION_ERROR_CODES.unavailable,
        message: 'This isn’t available yet.',
      }),
    );
  return {
    standing: unavailable,
    markSeen: unavailable,
    appeal: unavailable,
    tokenDecision: unavailable,
    appealWithToken: unavailable,
  };
}

async function createModerationApi(): Promise<ModerationApi> {
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    baseUrl = null;
  }
  return baseUrl ? createHttpModerationApi(baseUrl) : createUnavailableModerationApi();
}

/** The Moderation API for this environment (created once per page load). */
export function loadModerationApi(): Promise<ModerationApi> {
  moderationApiPromise ??= createModerationApi().catch((error: unknown) => {
    moderationApiPromise = null;
    throw error;
  });
  return moderationApiPromise;
}
