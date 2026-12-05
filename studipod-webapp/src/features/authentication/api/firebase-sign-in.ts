import { getFirebaseConfig } from '@/config/env';
import { ApiError, CLIENT_ERROR_CODES } from '@/lib/api/api-error';

import { AUTH_ERROR_CODES, type SsoProvider } from './contract';

const FIREBASE_APP_NAME = 'studipod';

/** Firebase errors that mean the candidate closed or cancelled the pop-up. */
const CANCELLED = new Set([
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/user-cancelled',
]);

function firebaseCode(error: unknown): string | null {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code: unknown }).code)
    : null;
}

function abortError(): DOMException {
  return new DOMException('Aborted', 'AbortError');
}

/**
 * Opens the Google or Apple pop-up through Firebase Authentication and returns the Firebase
 * ID token for the StudiPod API to verify. Firebase keeps no session of its own (in-memory
 * persistence, signed out straight after): the StudiPod API owns the session.
 * The SDK is loaded only when a provider button is pressed.
 */
export async function signInWithFirebase(
  provider: SsoProvider,
  signal?: AbortSignal,
): Promise<string> {
  const config = getFirebaseConfig();
  if (!config) {
    throw new ApiError({
      status: 503,
      code: AUTH_ERROR_CODES.unavailable,
      message: 'Google and Apple sign-in are not set up for this build.',
    });
  }
  const [{ getApps, initializeApp }, auth] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
  ]);
  if (signal?.aborted) throw abortError();

  const app =
    getApps().find((existing) => existing.name === FIREBASE_APP_NAME) ??
    initializeApp(config, FIREBASE_APP_NAME);
  const firebaseAuth = auth.getAuth(app);
  await auth.setPersistence(firebaseAuth, auth.inMemoryPersistence);

  const authProvider =
    provider === 'google' ? new auth.GoogleAuthProvider() : new auth.OAuthProvider('apple.com');
  if (authProvider instanceof auth.GoogleAuthProvider) {
    // The API finds or creates the account by email, so the email must be asked for.
    authProvider.addScope('email');
    authProvider.addScope('profile');
    authProvider.setCustomParameters({ prompt: 'select_account' });
  } else {
    authProvider.addScope('email');
    authProvider.addScope('name');
  }

  try {
    const credential = await auth.signInWithPopup(firebaseAuth, authProvider);
    if (signal?.aborted) throw abortError();
    return await credential.user.getIdToken();
  } catch (error: unknown) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw toApiError(error);
  } finally {
    await auth.signOut(firebaseAuth).catch(() => undefined);
  }
}

function toApiError(error: unknown): ApiError {
  const code = firebaseCode(error);
  if (code && CANCELLED.has(code)) {
    return new ApiError({
      status: 400,
      code: AUTH_ERROR_CODES.ssoCancelled,
      message: 'The sign-in window was closed.',
    });
  }
  if (code === 'auth/network-request-failed') {
    return new ApiError({
      status: 0,
      code: CLIENT_ERROR_CODES.network,
      message: 'Could not reach the sign-in service.',
    });
  }
  // Pop-up blocked, provider not enabled, unauthorised domain…: a generic problem.
  return new ApiError({
    status: 500,
    code: code ?? 'SSO_ERROR',
    message: 'Google or Apple sign-in failed.',
  });
}
