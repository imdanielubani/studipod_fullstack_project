'use client';

import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { loadOnboardingApi, type AnswerFor } from '../api';
import type { StepId } from '../lib/steps';
import { onboardingKeys } from './use-onboarding';

/** Saves what is on the open step (nothing when the step has nothing complete to save). */
type DraftSaver = () => Promise<void>;

type DraftRegistry = {
  /** The open step offers its saver; the returned function withdraws it. */
  register: (saver: DraftSaver) => () => void;
  /** Runs the open step's saver, if there is one. */
  run: () => Promise<void>;
};

function createRegistry(): DraftRegistry {
  let current: DraftSaver | null = null;
  return {
    register: (saver) => {
      current = saver;
      return () => {
        if (current === saver) current = null;
      };
    },
    run: async () => {
      await current?.();
    },
  };
}

const DraftContext = createContext<DraftRegistry | null>(null);

/** Held by the onboarding shell, so Save & exit can save the step that is open. */
export function ExitDraftProvider({ children }: { children: ReactNode }) {
  const [registry] = useState(createRegistry);
  return <DraftContext.Provider value={registry}>{children}</DraftContext.Provider>;
}

/**
 * A step tells Save & exit what it would save right now. `answer` returns the same answer
 * Continue saves, or null while the step isn't complete enough to save (Save & exit then
 * keeps the steps already saved and leaves this one as it was).
 */
export function useExitDraft<S extends StepId>(step: S, answer: () => AnswerFor<S> | null) {
  const registry = useContext(DraftContext);
  const queryClient = useQueryClient();
  // The latest answer, read only when Save & exit is pressed.
  const latestAnswer = useRef(answer);
  useEffect(() => {
    latestAnswer.current = answer;
  });

  useEffect(() => {
    if (!registry) return undefined;
    return registry.register(async () => {
      const value = latestAnswer.current();
      if (!value) return;
      const progress = await (await loadOnboardingApi()).saveStep(step, value);
      queryClient.setQueryData(onboardingKeys.progress, progress);
    });
  }, [registry, step, queryClient]);
}

/** For Save & exit: saves the open step, if it has anything to save. */
export function useSaveOpenStep(): () => Promise<void> {
  const registry = useContext(DraftContext);
  return async () => {
    await registry?.run();
  };
}
