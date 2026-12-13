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

/**
 * How the candidate signed in, when it was Google or Apple: the session itself doesn't say,
 * but the webapp knows at the moment of signing in. Kept for this tab only, with the
 * candidate's id, so a reload during onboarding still knows. Cleared when the session ends.
 */
const SIGN_IN_PROVIDER_KEY = 'studipod.sign-in-provider';

type StoredProvider = { candidateId: string; provider: SsoProvider };

function storeSignInProvider(value: StoredProvider | null): void {
  try {
    if (value) window.sessionStorage.setItem(SIGN_IN_PROVIDER_KEY, JSON.stringify(value));
    else window.sessionStorage.removeItem(SIGN_IN_PROVIDER_KEY);
  } catch {
    // Storage blocked: the in-memory copy still works until a reload.
  }
}

function storedSignInProvider(candidateId: string): SsoProvider | null {
  try {
    const raw = window.sessionStorage.getItem(SIGN_IN_PROVIDER_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<StoredProvider>;
    const isKnown = value.provider === 'google' || value.provider === 'apple';
    return isKnown && value.candidateId === candidateId ? (value.provider ?? null) : null;
  } catch {
    return null;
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
  /** Google or Apple when the candidate signed in with one in this tab; null otherwise. */
  signInProvider: SsoProvider | null;
  /** Set when a session ends, so signed-in pages know whether to say it expired. */
  endReason: SessionEndReason | null;
  /** Counts session endings, so a page can tell an ending that happened while it was open. */
  endings: number;
  /**
   * Keeps the session. `provider` is given when the candidate has just signed in with Google
   * or Apple; without it (a restored session) the provider remembered for this tab is kept.
   */
  setSession: (session: Session, provider?: SsoProvider) => void;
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
  signInProvider: null,
  endReason: null,
  endings: 0,
  setSession: (session, provider) => {
    rememberEmail(session.candidate.email);
    const candidateId = session.candidate.id;
    if (provider) storeSignInProvider({ candidateId, provider });
    set({
      session,
      lastEmail: session.candidate.email,
      endReason: null,
      signInProvider: provider ?? storedSignInProvider(candidateId),
    });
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
  clearSession: (reason) => {
    storeSignInProvider(null);
    set((state) => ({
      session: null,
      signInProvider: null,
      endReason: reason ?? null,
      endings: state.endings + 1,
    }));
  },
  setSsoNotice: (ssoNotice) => set({ ssoNotice }),
}));
