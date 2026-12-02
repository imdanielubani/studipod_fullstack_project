/** Why a candidate session ended (stored on `user_sessions.revoked_reason`). */
export const CANDIDATE_SESSION_REVOKED_REASONS = {
  idle: 'idle',
  tokenReuse: 'token-reuse',
  accountSuspended: 'account-suspended',
} as const;

export const CANDIDATE_AUTH_RULES = {
  /**
   * Two tabs (or the app and a tab) refreshing at the same moment present the same
   * token. The second presenter within this window gets one successor, once. It also
   * covers the webapp's retry after a response that was rotated but timed out (8 s
   * client timeout + 2 s retry delay), so a slow network never ends a healthy session.
   */
  refreshReuseGraceMs: 30_000,
} as const;
