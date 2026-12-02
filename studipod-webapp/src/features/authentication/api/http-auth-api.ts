import { z } from 'zod';

import { isApiError } from '@/lib/api/api-error';
import { apiRequest } from '@/lib/api/http-client';
import { useSessionStore } from '@/stores/session-store';

import type { AuthApi, Candidate, Session, VerificationChallenge } from './contract';
import { signInWithFirebase } from './firebase-sign-in';

/**
 * Candidate authentication routes of studipod-backend (`src/gateway/candidate-auth`),
 * relative to NEXT_PUBLIC_API_URL. Admin routes (`/admin/auth`) are never called here.
 */
export const AUTH_ENDPOINTS = {
  signUp: '/auth/sign-up',
  logIn: '/auth/log-in',
  logInWithFirebase: '/auth/oauth/firebase',
  refresh: '/auth/refresh',
  logOut: '/auth/log-out',
  verifyEmail: '/auth/email/verify',
  resendVerification: '/auth/email/resend',
  forgotPassword: '/auth/password/forgot',
  validateResetToken: '/auth/password/reset/validate',
  resetPassword: '/auth/password/reset',
  deleteAccount: '/auth/account/delete',
} as const;

/**
 * The splash shows "Slow connection" at 8 seconds, so refresh gives up then and retries.
 * The backend accepts the retry of a token it rotated but whose answer never arrived for
 * 30 seconds, so a slow network never ends a healthy session.
 */
export const REFRESH_TIMEOUT_MS = 8_000;

const UNAUTHORIZED = 401;

export const candidateSchema: z.ZodType<Candidate> = z.object({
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

const verificationChallengeSchema: z.ZodType<VerificationChallenge> = z.object({
  resendAvailableAt: z.iso.datetime({ offset: true }),
});

const resetTokenInfoSchema = z.object({ email: z.string().min(1) });

type SignInWithProvider = typeof signInWithFirebase;

/**
 * The real API. Google / Apple sign-in runs the Firebase pop-up in the browser, then the
 * API verifies the Firebase ID token and starts a normal StudiPod session.
 */
export function createHttpAuthApi(
  baseUrl: string,
  signInWithProvider: SignInWithProvider = signInWithFirebase,
): AuthApi {
  const refresh: AuthApi['refresh'] = ({ signal } = {}) =>
    apiRequest(baseUrl, AUTH_ENDPOINTS.refresh, {
      method: 'POST',
      schema: sessionSchema,
      signal,
      timeoutMs: REFRESH_TIMEOUT_MS,
    });

  /**
   * Calls a route that needs the access token (kept in memory). If it expired (401),
   * refreshes once from the cookie and retries; a second 401 means signed out.
   */
  async function withAccessToken<T>(
    send: (accessToken: string | undefined) => Promise<T>,
  ): Promise<T> {
    try {
      return await send(useSessionStore.getState().session?.accessToken);
    } catch (error: unknown) {
      if (!isApiError(error) || error.status !== UNAUTHORIZED) throw error;
      const session = await refresh();
      useSessionStore.getState().setSession(session);
      return send(session.accessToken);
    }
  }

  return {
    refresh,

    logInWithProvider: async ({ provider, signal }) => {
      const idToken = await signInWithProvider(provider, signal);
      const session = await apiRequest(baseUrl, AUTH_ENDPOINTS.logInWithFirebase, {
        method: 'POST',
        schema: sessionSchema,
        body: { idToken },
      });
      // Cancelled while the API answered: the hook ignores the result.
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      return session;
    },

    signUp: (input) =>
      apiRequest(baseUrl, AUTH_ENDPOINTS.signUp, {
        method: 'POST',
        schema: sessionSchema,
        body: input,
      }),

    logIn: (input) =>
      apiRequest(baseUrl, AUTH_ENDPOINTS.logIn, {
        method: 'POST',
        schema: sessionSchema,
        body: input,
      }),

    verifyEmail: ({ code }) =>
      withAccessToken((accessToken) =>
        apiRequest(baseUrl, AUTH_ENDPOINTS.verifyEmail, {
          method: 'POST',
          schema: candidateSchema,
          body: { code },
          accessToken,
        }),
      ),

    resendVerification: () =>
      withAccessToken((accessToken) =>
        apiRequest(baseUrl, AUTH_ENDPOINTS.resendVerification, {
          method: 'POST',
          schema: verificationChallengeSchema,
          accessToken,
        }),
      ),

    requestPasswordReset: ({ email }) =>
      apiRequest(baseUrl, AUTH_ENDPOINTS.forgotPassword, {
        method: 'POST',
        schema: null,
        body: { email },
      }),

    validateResetToken: ({ token }) =>
      apiRequest(baseUrl, AUTH_ENDPOINTS.validateResetToken, {
        method: 'POST',
        schema: resetTokenInfoSchema,
        body: { token },
      }),

    resetPassword: (input) =>
      apiRequest(baseUrl, AUTH_ENDPOINTS.resetPassword, {
        method: 'POST',
        schema: null,
        body: input,
      }),

    // The refresh cookie and the access token both name the session to end.
    logOut: ({ allDevices }) =>
      apiRequest(baseUrl, AUTH_ENDPOINTS.logOut, {
        method: 'POST',
        schema: null,
        body: { allDevices },
        accessToken: useSessionStore.getState().session?.accessToken,
      }),

    deleteAccount: ({ password }) =>
      withAccessToken((accessToken) =>
        apiRequest(baseUrl, AUTH_ENDPOINTS.deleteAccount, {
          method: 'POST',
          schema: null,
          body: { password },
          accessToken,
        }),
      ),
  };
}
