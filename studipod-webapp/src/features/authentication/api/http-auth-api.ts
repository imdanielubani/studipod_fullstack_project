import { z } from 'zod';

import { apiRequest } from '@/lib/api/http-client';

import type { AuthApi, Session } from './contract';

/** Candidate authentication routes of studipod-backend (`src/gateway/candidate-auth`). */
export const AUTH_ENDPOINTS = {
  refresh: '/auth/refresh',
} as const;

/**
 * The splash shows "Slow connection" at 8 seconds, so refresh gives up then and retries.
 * The backend accepts the retry of a token it rotated but whose answer never arrived for
 * 30 seconds, so a slow network never ends a healthy session.
 */
export const REFRESH_TIMEOUT_MS = 8_000;

const candidateSchema = z.object({
  id: z.string().min(1),
  email: z.string().min(1),
  firstName: z.string(),
  lastName: z.string(),
  emailVerified: z.boolean(),
  onboardingCompleted: z.boolean(),
});

export const sessionSchema: z.ZodType<Session> = z.object({
  accessToken: z.string().min(1),
  accessTokenExpiresAt: z.iso.datetime({ offset: true }),
  candidate: candidateSchema,
});

/**
 * The real API. Only the operations the backend already serves are implemented; the
 * rest use `unavailable` until their routes ship (docs/api-integration/
 * candidate-authentication-requirements.md).
 */
export function createHttpAuthApi(baseUrl: string, unavailable: Omit<AuthApi, 'refresh'>): AuthApi {
  return {
    ...unavailable,
    refresh: ({ signal } = {}) =>
      apiRequest(baseUrl, AUTH_ENDPOINTS.refresh, {
        method: 'POST',
        schema: sessionSchema,
        signal,
        timeoutMs: REFRESH_TIMEOUT_MS,
      }),
  };
}
