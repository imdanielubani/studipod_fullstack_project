'use client';

import { useEffect, useRef, useState } from 'react';

import { useSessionStore } from '@/stores/session-store';

import {
  AUTH_ERROR_CODES,
  isTwoStepRequired,
  loadAuthApi,
  type Session,
  type SsoProvider,
  type TwoStepChallenge,
} from '../api';
import { classifyAuthError, isAbort, metaString, type AuthFailure } from '../lib/errors';

export type SsoProblem =
  | { kind: 'closed'; provider: SsoProvider }
  | { kind: 'has-password'; provider: SsoProvider; email: string }
  | { kind: 'failure'; failure: AuthFailure; provider: SsoProvider }
  /** Two-step verification is on: the code step comes next (no session yet). */
  | { kind: 'two-step'; provider: SsoProvider; challenge: TwoStepChallenge };

type UseSsoOptions = {
  onSuccess: (session: Session) => void;
  onProblem: (problem: SsoProblem) => void;
};

/** Google / Apple sign-in: tracks the "Connecting" state and maps provider outcomes. */
export function useSso({ onSuccess, onProblem }: UseSsoOptions) {
  const [provider, setProvider] = useState<SsoProvider | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const setSession = useSessionStore((state) => state.setSession);

  useEffect(() => () => controllerRef.current?.abort(), []);

  // Load the provider scripts with the screen: a pop-up opened late is blocked by browsers.
  useEffect(() => {
    loadAuthApi()
      .then((api) => api.prepareProviders?.())
      .catch(() => undefined);
  }, []);

  const start = async (selected: SsoProvider) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setProvider(selected);
    try {
      const api = await loadAuthApi();
      const session = await api.logInWithProvider({
        provider: selected,
        signal: controller.signal,
      });
      // Cancelled or left the page while the provider finished: ignore the result.
      if (controller.signal.aborted) return;
      // Remembered so onboarding can say "Signed in with Google".
      setSession(session, selected);
      onSuccess(session);
    } catch (error: unknown) {
      if (isAbort(error) || controller.signal.aborted) return;
      setProvider(null);
      if (isTwoStepRequired(error)) {
        onProblem({ kind: 'two-step', provider: selected, challenge: error.challenge });
        return;
      }
      const failure = classifyAuthError(error);
      if (failure.kind === 'code' && failure.code === AUTH_ERROR_CODES.ssoCancelled) {
        onProblem({ kind: 'closed', provider: selected });
      } else if (failure.kind === 'code' && failure.code === AUTH_ERROR_CODES.ssoEmailHasPassword) {
        onProblem({
          kind: 'has-password',
          provider: selected,
          email: metaString(failure.meta, 'email') ?? '',
        });
      } else {
        onProblem({ kind: 'failure', failure, provider: selected });
      }
    }
  };

  const cancel = () => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setProvider(null);
  };

  return { connecting: provider, start: (selected: SsoProvider) => void start(selected), cancel };
}
