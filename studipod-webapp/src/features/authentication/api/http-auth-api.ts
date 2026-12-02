import { z } from 'zod';

import { apiRequest } from '@/lib/api/http-client';
import { useSessionStore } from '@/stores/session-store';

import type { AuthApi, VerificationChallenge } from './contract';
import { signInWithFirebase } from './firebase-sign-in';
import {
  candidateSchema,
  refreshSession,
  sessionSchema,
  withAccessToken as withToken,
} from './session-request';

export { candidateSchema, REFRESH_TIMEOUT_MS, sessionSchema } from './session-request';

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
  const refresh: AuthApi['refresh'] = ({ signal } = {}) => refreshSession(baseUrl, signal);
  const withAccessToken = <T>(send: (accessToken: string | undefined) => Promise<T>) =>
    withToken(baseUrl, send);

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
