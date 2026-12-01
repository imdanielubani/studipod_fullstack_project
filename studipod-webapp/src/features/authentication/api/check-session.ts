export type SessionStatus = 'signed-in' | 'signed-out';

/** Resolves whether the candidate has a session. Rejects on network failure so callers can retry. */
export type CheckSession = (signal: AbortSignal) => Promise<SessionStatus>;

/**
 * Start-up session check (docs/authentication/authentication-and-session.md).
 *
 * It becomes the silent refresh once the backend exposes the candidate refresh endpoint.
 * Until then the session state is unknown, so it fails closed and reports "signed out".
 */
export const checkSession: CheckSession = () => Promise.resolve('signed-out');
