import { z } from 'zod';

import { apiRequest } from '@/lib/api/http-client';
import { useSessionStore } from '@/stores/session-store';

import {
  TwoStepRequired,
  type AuthApi,
  type Session,
  type SsoProvider,
  type VerificationChallenge,
} from './contract';
import { signInWithApple } from './firebase-sign-in';
import { preloadGoogleSignIn, signInWithGoogle } from './google-sign-in';
import {
  candidateSchema,
  refreshSession,
  renewSession,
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
  logInWithGoogle: '/auth/oauth/google',
  logInWithFirebase: '/auth/oauth/firebase',
  refresh: '/auth/refresh',
  logOut: '/auth/log-out',
  verifyEmail: '/auth/email/verify',
  resendVerification: '/auth/email/resend',
  forgotPassword: '/auth/password/forgot',
  validateResetToken: '/auth/password/reset/validate',
  resetPassword: '/auth/password/reset',
  verifyTwoStep: '/auth/two-step/verify',
} as const;

const twoStepChallengeSchema = z.object({
  twoStepRequired: z.literal(true),
  challengeToken: z.string().min(1),
  expiresAt: z.iso.datetime({ offset: true }),
});

/** Log in answers a session, or the two-step challenge when two-step verification is on. */
const logInAnswerSchema = z.union([twoStepChallengeSchema, sessionSchema]);

function sessionOrTwoStep(answer: z.infer<typeof logInAnswerSchema>): Session {
  if ('twoStepRequired' in answer) {
    throw new TwoStepRequired({
      challengeToken: answer.challengeToken,
      expiresAt: answer.expiresAt,
    });
  }
  return answer;
}

const verificationChallengeSchema: z.ZodType<VerificationChallenge> = z.object({
  resendAvailableAt: z.iso.datetime({ offset: true }),
});

const resetTokenInfoSchema = z.object({ email: z.string().min(1) });

/** Opens a provider's pop-up and returns what the API verifies. */
export type ProviderPopups = {
  /** Google's own pop-up: the one-time authorization code. */
  google: (signal?: AbortSignal) => Promise<string>;
  /** Apple through Firebase: the Firebase ID token. */
  apple: (signal?: AbortSignal) => Promise<string>;
  /** Gets the pop-ups ready before a button is pressed. */
  prepare: () => void;
};

const PROVIDER_POPUPS: ProviderPopups = {
  google: signInWithGoogle,
  apple: signInWithApple,
  prepare: preloadGoogleSignIn,
};

/** Where each provider's proof goes, and under which field. */
function providerRequest(provider: SsoProvider, proof: string) {
  return provider === 'google'
    ? { path: AUTH_ENDPOINTS.logInWithGoogle, body: { code: proof } }
    : { path: AUTH_ENDPOINTS.logInWithFirebase, body: { idToken: proof } };
}

/**
 * The real API. Google sign-in opens Google's own pop-up and the API exchanges the code with
 * Google; Apple sign-in runs the Firebase pop-up and the API verifies the Firebase ID token.
 * Either way the API starts a normal StudiPod session.
 */
export function createHttpAuthApi(
  baseUrl: string,
  popups: ProviderPopups = PROVIDER_POPUPS,
): AuthApi {
  const refresh: AuthApi['refresh'] = ({ signal } = {}) => refreshSession(baseUrl, signal);
  const withAccessToken = <T>(send: (accessToken: string | undefined) => Promise<T>) =>
    withToken(baseUrl, send);

  return {
    refresh,
    renew: () => renewSession(baseUrl),

    prepareProviders: () => popups.prepare(),

    logInWithProvider: async ({ provider, signal }) => {
      const proof = await popups[provider](signal);
      // Cancelled while the pop-up was open: nothing is sent.
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const { path, body } = providerRequest(provider, proof);
      const answer = await apiRequest(baseUrl, path, {
        method: 'POST',
        schema: logInAnswerSchema,
        body,
      });
      // Cancelled while the API answered: the hook ignores the result.
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      return sessionOrTwoStep(answer);
    },

    signUp: (input) =>
      apiRequest(baseUrl, AUTH_ENDPOINTS.signUp, {
        method: 'POST',
        schema: sessionSchema,
        body: input,
      }),

    logIn: async (input) =>
      sessionOrTwoStep(
        await apiRequest(baseUrl, AUTH_ENDPOINTS.logIn, {
          method: 'POST',
          schema: logInAnswerSchema,
          body: input,
        }),
      ),

    verifyTwoStep: (input) =>
      apiRequest(baseUrl, AUTH_ENDPOINTS.verifyTwoStep, {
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
  };
}
