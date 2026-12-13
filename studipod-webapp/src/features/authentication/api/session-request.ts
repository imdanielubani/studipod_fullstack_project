import { z } from 'zod';

import { isApiError } from '@/lib/api/api-error';
import { apiRequest } from '@/lib/api/http-client';
import { useSessionStore } from '@/stores/session-store';

import { CANDIDATE_PLANS, type Candidate, type Session } from './contract';

/**
 * The splash shows "Slow connection" at 8 seconds, so refresh gives up then and retries.
 * The backend accepts the retry of a token it rotated but whose answer never arrived for
 * 30 seconds, so a slow network never ends a healthy session.
 */
export const REFRESH_TIMEOUT_MS = 8_000;
export const REFRESH_PATH = '/auth/refresh';

const UNAUTHORIZED = 401;

export const candidateSchema: z.ZodType<Candidate> = z.object({
  id: z.string().min(1),
  email: z.string().min(1),
  firstName: z.string(),
  lastName: z.string(),
  emailVerified: z.boolean(),
  onboardingCompleted: z.boolean(),
  // An API from before this field existed never shows the intro rather than failing log in.
  homeIntroSeen: z.boolean().default(true),
  // An API from before plans existed means everyone is on Free.
  plan: z.enum(CANDIDATE_PLANS).default('free'),
});

export const sessionSchema: z.ZodType<Session> = z.object({
  accessToken: z.string().min(1),
  accessTokenExpiresAt: z.iso.datetime({ offset: true }),
  candidate: candidateSchema,
  accountRestored: z.boolean().optional(),
});

/** Exchanges the HttpOnly refresh cookie for a new session. */
export function refreshSession(baseUrl: string, signal?: AbortSignal): Promise<Session> {
  return apiRequest(baseUrl, REFRESH_PATH, {
    method: 'POST',
    schema: sessionSchema,
    signal,
    timeoutMs: REFRESH_TIMEOUT_MS,
  });
}

let renewal: Promise<Session> | null = null;

/**
 * Renews the session once for everyone who needs it at the same moment. The refresh token
 * rotates on every use, so parallel refreshes would race each other; callers that arrive
 * while one is running share its answer. The new session is kept in the store. A refusal
 * (401) ends the session as expired.
 */
export function renewSession(baseUrl: string): Promise<Session> {
  renewal ??= refreshSession(baseUrl)
    .then((session) => {
      useSessionStore.getState().setSession(session);
      return session;
    })
    .catch((error: unknown) => {
      if (isApiError(error) && error.status === UNAUTHORIZED) {
        useSessionStore.getState().clearSession('expired');
      }
      throw error;
    })
    .finally(() => {
      renewal = null;
    });
  return renewal;
}

/**
 * Calls a route that needs the access token (kept in memory only). If it has expired (401),
 * renews once from the cookie and retries; a second 401 means signed out and is passed on.
 */
export async function withAccessToken<T>(
  baseUrl: string,
  send: (accessToken: string | undefined) => Promise<T>,
): Promise<T> {
  try {
    return await send(useSessionStore.getState().session?.accessToken);
  } catch (error: unknown) {
    if (!isApiError(error) || error.status !== UNAUTHORIZED) throw error;
    const session = await renewSession(baseUrl);
    return send(session.accessToken);
  }
}
