import { getGoogleClientId } from '@/config/env';
import { ApiError, CLIENT_ERROR_CODES } from '@/lib/api/api-error';

import { AUTH_ERROR_CODES } from './contract';

/** Google Identity Services, served by Google (it cannot be bundled). */
export const GOOGLE_IDENTITY_SCRIPT = 'https://accounts.google.com/gsi/client';
/** The scopes the API needs: who the candidate is, their email and their name. */
export const GOOGLE_SCOPES = 'openid email profile';
const SCRIPT_TIMEOUT_MS = 15_000;
const STATE_BYTES = 16;

type CodeResponse = {
  code?: string;
  state?: string;
  error?: string;
  error_description?: string;
};

type ClientError = { type?: string; message?: string };

type CodeClientConfig = {
  client_id: string;
  scope: string;
  ux_mode: 'popup';
  select_account: boolean;
  state: string;
  callback: (response: CodeResponse) => void;
  error_callback: (error: ClientError) => void;
};

/** The part of `google.accounts.oauth2` used here. */
export type GoogleOAuth2 = {
  initCodeClient(config: CodeClientConfig): { requestCode(): void };
};

type WindowWithGoogle = Window & { google?: { accounts?: { oauth2?: GoogleOAuth2 } } };

let scriptPromise: Promise<GoogleOAuth2> | null = null;

function loadedOAuth2(): GoogleOAuth2 | null {
  return (window as WindowWithGoogle).google?.accounts?.oauth2 ?? null;
}

function unreachable(): ApiError {
  return new ApiError({
    status: 0,
    code: CLIENT_ERROR_CODES.network,
    message: 'Could not reach Google sign-in.',
  });
}

function abortError(): DOMException {
  return new DOMException('Aborted', 'AbortError');
}

/** Loads Google Identity Services once per page; a failed load can be tried again. */
export function loadGoogleIdentity(): Promise<GoogleOAuth2> {
  const ready = loadedOAuth2();
  if (ready) return Promise.resolve(ready);
  scriptPromise ??= new Promise<GoogleOAuth2>((resolve, reject) => {
    const script = document.createElement('script');
    const timer = window.setTimeout(() => fail(), SCRIPT_TIMEOUT_MS);
    function fail() {
      window.clearTimeout(timer);
      script.remove();
      scriptPromise = null;
      reject(unreachable());
    }
    script.src = GOOGLE_IDENTITY_SCRIPT;
    script.async = true;
    script.onload = () => {
      const oauth2 = loadedOAuth2();
      if (!oauth2) return fail();
      window.clearTimeout(timer);
      resolve(oauth2);
    };
    script.onerror = () => fail();
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/**
 * Starts loading Google's script before any button is pressed, so pressing "Continue with
 * Google" opens the pop-up straight away (browsers block pop-ups opened later). Does
 * nothing when this build has no Google client ID; a failed load is retried on press.
 */
export function preloadGoogleSignIn(): void {
  if (typeof window === 'undefined' || !getGoogleClientId()) return;
  loadGoogleIdentity().catch(() => undefined);
}

function randomState(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(STATE_BYTES));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function cancelled(): ApiError {
  return new ApiError({
    status: 400,
    code: AUTH_ERROR_CODES.ssoCancelled,
    message: 'The sign-in window was closed.',
  });
}

function failed(code: string): ApiError {
  return new ApiError({ status: 500, code, message: 'Google sign-in failed.' });
}

/** Google's answer in the pop-up: the code, or why there is none. */
function fromResponse(response: CodeResponse, state: string): string | ApiError {
  if (response.error === 'access_denied') return cancelled();
  if (response.error) return failed(`GOOGLE_${response.error.toUpperCase()}`);
  // The reply must belong to this sign-in (guards against a forged pop-up reply).
  if (response.state !== state) return failed('GOOGLE_STATE_MISMATCH');
  if (!response.code) return failed('GOOGLE_NO_CODE');
  return response.code;
}

function fromClientError(error: ClientError): ApiError {
  if (error.type === 'popup_closed') return cancelled();
  if (error.type === 'popup_failed_to_open') return failed('GOOGLE_POPUP_BLOCKED');
  return failed('GOOGLE_ERROR');
}

/**
 * Opens Google's own sign-in pop-up (Google Identity Services, authorization code flow)
 * and returns the one-time code for the StudiPod API, which exchanges and verifies it with
 * Google and starts the usual StudiPod session. Nothing is kept in the browser.
 */
export async function signInWithGoogle(signal?: AbortSignal): Promise<string> {
  const clientId = getGoogleClientId();
  if (!clientId) {
    throw new ApiError({
      status: 503,
      code: AUTH_ERROR_CODES.unavailable,
      message: 'Google sign-in is not set up for this build.',
    });
  }
  const oauth2 = await loadGoogleIdentity();
  if (signal?.aborted) throw abortError();

  const state = randomState();
  return new Promise<string>((resolve, reject) => {
    let settled = false;
    const settle = (outcome: string | ApiError | DOMException) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      if (typeof outcome === 'string') resolve(outcome);
      else reject(outcome);
    };
    // Google's pop-up cannot be closed from here: a cancelled sign-in ignores its answer.
    const onAbort = () => settle(abortError());
    signal?.addEventListener('abort', onAbort, { once: true });

    const client = oauth2.initCodeClient({
      client_id: clientId,
      scope: GOOGLE_SCOPES,
      ux_mode: 'popup',
      select_account: true,
      state,
      callback: (response) => settle(fromResponse(response, state)),
      error_callback: (error) => settle(fromClientError(error)),
    });
    client.requestCode();
  });
}
