import { create } from 'zustand';

import type { Candidate, Session, SsoProvider } from '@/features/authentication/api/contract';

/** Shown on Log in after a provider sign-in finds an account that has a password. */
export type SsoNotice = { provider: SsoProvider; email: string };

type SessionState = {
  /** In memory only: never persisted to storage (docs/security/security-architecture.md). */
  session: Session | null;
  /** Last email used on this device, to prefill Log in after the session expires. */
  lastEmail: string | null;
  /** Email of an account deleted in this tab, for the confirmation screen. */
  deletedEmail: string | null;
  ssoNotice: SsoNotice | null;
  setSession: (session: Session) => void;
  updateCandidate: (candidate: Candidate) => void;
  /** Onboarding finished: later log-ins go straight to Home. */
  markOnboardingCompleted: () => void;
  /** The Home intro was skipped or finished; the account remembers it too. */
  markHomeIntroSeen: () => void;
  clearSession: () => void;
  setDeletedEmail: (email: string) => void;
  setSsoNotice: (notice: SsoNotice | null) => void;
};

export const useSessionStore = create<SessionState>()((set) => ({
  session: null,
  lastEmail: null,
  deletedEmail: null,
  ssoNotice: null,
  setSession: (session) => set({ session, lastEmail: session.candidate.email }),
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
  clearSession: () => set({ session: null }),
  setDeletedEmail: (email) => set({ deletedEmail: email, session: null, lastEmail: null }),
  setSsoNotice: (ssoNotice) => set({ ssoNotice }),
}));
