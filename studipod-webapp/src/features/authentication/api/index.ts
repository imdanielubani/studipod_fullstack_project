import { getApiBaseUrl } from '@/config/env';
import { ApiError } from '@/lib/api/api-error';

import { AUTH_ERROR_CODES, type AuthApi } from './contract';
import { createHttpAuthApi } from './http-auth-api';

export * from './contract';

let authApiPromise: Promise<AuthApi> | null = null;

/** For operations the backend does not serve yet (or builds without an API URL): reports them as unavailable. */
function createUnavailableAuthApi(): AuthApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: AUTH_ERROR_CODES.unavailable,
        message: 'Candidate authentication is not available yet.',
      }),
    );
  return {
    signUp: unavailable,
    logIn: unavailable,
    logInWithProvider: unavailable,
    verifyTwoStep: unavailable,
    refresh: unavailable,
    renew: unavailable,
    verifyEmail: unavailable,
    resendVerification: unavailable,
    requestPasswordReset: unavailable,
    validateResetToken: unavailable,
    resetPassword: unavailable,
    logOut: unavailable,
  };
}

async function createAuthApi(): Promise<AuthApi> {
  // NODE_ENV is inlined at build time, so production bundles drop this branch and never
  // include the mock module.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const { createMockAuthApi } = await import('./mock-auth-api');
    return createMockAuthApi();
  }
  const unavailable = createUnavailableAuthApi();
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it): fail closed.
    baseUrl = null;
  }
  return baseUrl ? createHttpAuthApi(baseUrl) : unavailable;
}

/** The authentication API for this environment (created once per page load). */
export function loadAuthApi(): Promise<AuthApi> {
  authApiPromise ??= createAuthApi().catch((error: unknown) => {
    authApiPromise = null;
    throw error;
  });
  return authApiPromise;
}
