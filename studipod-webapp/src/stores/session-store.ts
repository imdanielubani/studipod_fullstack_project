import { create } from 'zustand';

import type { Candidate, Session, SsoProvider } from '@/features/authentication/api/contract';

/** Shown on Log in after a provider sign-in finds an account that has a password. */
export type SsoNotice = { provider: SsoProvider; email: string };

/** Why the session ended: the candidate logged out, or it could no longer be renewed. */
export type SessionEndReason = 'log-out' | 'expired';

/**
 * The last email used on this device, kept for this browser tab only (never a token), so
 * Log in can prefill it after the session expires, even after a reload.
 */
const LAST_EMAIL_KEY = 'studipod.last-email';

function rememberEmail(email: string): void {
  try {
    window.sessionStorage.setItem(LAST_EMAIL_KEY, email);
  } catch {
    // Storage blocked (private mode, tests without a window): the in-memory copy still works.
  }
}

/** The email remembered for this tab, if any. */
export function readRememberedEmail(): string | null {
  try {
    return window.sessionStorage.getItem(LAST_EMAIL_KEY);
  } catch {
    return null;
  }
}

type SessionState = {
  /** In memory only: never persisted to storage (docs/security/security-architecture.md). */
  session: Session | null;
  /** Last email used on this device, to prefill Log in after the session expires. */
  lastEmail: string | null;
  ssoNotice: SsoNotice | null;
  /** Set when a session ends, so signed-in pages know whether to say it expired. */
  endReason: SessionEndReason | null;
  /** Counts session endings, so a page can tell an ending that happened while it was open. */
  endings: number;
  setSession: (session: Session) => void;
  updateCandidate: (candidate: Candidate) => void;
  /** Onboarding finished: later log-ins go straight to Home. */
  markOnboardingCompleted: () => void;
  /** The Home intro was skipped or finished; the account remembers it too. */
  markHomeIntroSeen: () => void;
  clearSession: (reason?: SessionEndReason) => void;
  setSsoNotice: (notice: SsoNotice | null) => void;
};

export const useSessionStore = create<SessionState>()((set) => ({
  session: null,
  lastEmail: null,
  ssoNotice: null,
  endReason: null,
  endings: 0,
  setSession: (session) => {
    rememberEmail(session.candidate.email);
    set({ session, lastEmail: session.candidate.email, endReason: null });
  },
  updateCandidate: (candidate) =>
    set((state) => (state.session ? { session: { ...state.session, candidate } } : state)),
  markOnboardingCompleted: () =>
    set((state) =>
      state.session
        ? {
            session: {
              ...state.session,
              candidate: { ...state.session.candidate, onboardingCompleted: true },
            },
          }
        : state,
    ),
  markHomeIntroSeen: () =>
    set((state) =>
      state.session
        ? {
            session: {
              ...state.session,
              candidate: { ...state.session.candidate, homeIntroSeen: true },
            },
          }
        : state,
    ),
  clearSession: (reason) =>
    set((state) => ({ session: null, endReason: reason ?? null, endings: state.endings + 1 })),
  setSsoNotice: (ssoNotice) => set({ ssoNotice }),
}));
