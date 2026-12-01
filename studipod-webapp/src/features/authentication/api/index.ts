import { ApiError } from '@/lib/api/api-error';

import { AUTH_ERROR_CODES, type AuthApi } from './contract';

export * from './contract';

let authApiPromise: Promise<AuthApi> | null = null;

/** Used until the backend publishes candidate authentication: every call reports it as unavailable. */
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
    refresh: unavailable,
    verifyEmail: unavailable,
    resendVerification: unavailable,
    requestPasswordReset: unavailable,
    validateResetToken: unavailable,
    resetPassword: unavailable,
    logOut: unavailable,
    deleteAccount: unavailable,
  };
}

async function createAuthApi(): Promise<AuthApi> {
  // NODE_ENV is inlined at build time, so production bundles drop this branch and never
  // include the mock module.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') {
    const { createMockAuthApi } = await import('./mock-auth-api');
    return createMockAuthApi();
  }
  return createUnavailableAuthApi();
}

/** The authentication API for this environment (created once per page load). */
export function loadAuthApi(): Promise<AuthApi> {
  authApiPromise ??= createAuthApi().catch((error: unknown) => {
    authApiPromise = null;
    throw error;
  });
  return authApiPromise;
}
