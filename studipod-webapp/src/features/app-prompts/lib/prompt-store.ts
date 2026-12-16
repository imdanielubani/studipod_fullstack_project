import { create } from 'zustand';

import {
  loadDismissed,
  saveDismissed,
  withDismissed,
  type Dismissed,
  type PromptKind,
} from './prompt-memory';

type PromptStore = {
  /** Each candidate's choices in this visit, once read from storage. */
  dismissed: Readonly<Record<string, Dismissed>>;
  /** Reads a candidate's choices for this visit. */
  load: (candidateId: string) => void;
  /** Puts a banner away (or brings it back) for the rest of this visit. */
  setDismissed: (candidateId: string, kind: PromptKind, value: boolean) => void;
};

/**
 * The banner choices shared by the banner's pieces, so a Not now shows everywhere at once.
 * Storage itself lives in `prompt-memory.ts`.
 */
export const usePromptStore = create<PromptStore>((set, get) => ({
  dismissed: {},
  load: (candidateId) => {
    if (get().dismissed[candidateId]) return;
    const loaded = loadDismissed(candidateId);
    set((state) => ({ dismissed: { ...state.dismissed, [candidateId]: loaded } }));
  },
  setDismissed: (candidateId, kind, value) => {
    const current = get().dismissed[candidateId] ?? loadDismissed(candidateId);
    const next = withDismissed(current, kind, value);
    if (next !== current) saveDismissed(candidateId, next);
    set((state) => ({ dismissed: { ...state.dismissed, [candidateId]: next } }));
  },
}));

/** Tests only: forget what was read. */
export function resetPromptStore(): void {
  usePromptStore.setState({ dismissed: {} });
}
