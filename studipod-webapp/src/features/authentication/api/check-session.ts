import { isApiError } from '@/lib/api/api-error';
import { useSessionStore } from '@/stores/session-store';

import { AUTH_ERROR_CODES, type Session } from './contract';
import { loadAuthApi } from './index';

/**
 * Resolves the candidate's session (null when signed out). Rejects on network problems,
 * timeouts, rate limiting and server errors so the caller can retry.
 */
export type CheckSession = (signal: AbortSignal) => Promise<Session | null>;

const TOO_MANY_REQUESTS = 429;

/** Errors worth retrying: no answer yet, rather than a clear "no session". */
function isTemporary(error: unknown): boolean {
  if (!isApiError(error)) return true;
  if (error.code === AUTH_ERROR_CODES.unavailable) return false;
  return error.isRetryable || error.status === TOO_MANY_REQUESTS;
}

/**
 * Start-up session check (docs/authentication/authentication-and-session.md): one silent
 * refresh from the HttpOnly cookie. On success the session is kept in memory for the
 * pages that follow. It fails closed: any clear refusal (401, an unknown 4xx, or a build
 * without candidate authentication) means "signed out".
 */
export const checkSession: CheckSession = async (signal) => {
  const api = await loadAuthApi();
  try {
    const session = await api.refresh({ signal });
    useSessionStore.getState().setSession(session);
    return session;
  } catch (error: unknown) {
    if (signal.aborted || isTemporary(error)) throw error;
    useSessionStore.getState().clearSession();
    return null;
  }
};
