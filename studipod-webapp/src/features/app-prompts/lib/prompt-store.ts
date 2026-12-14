import { create } from 'zustand';

import { loadMemory, saveMemory, type PromptMemory } from './prompt-memory';

type PromptStore = {
  /** Each candidate's memory on this device, once read from storage. */
  memories: Readonly<Record<string, PromptMemory>>;
  /** The clock the banner rules use; moved on by `tick` and by every change. */
  now: number | null;
  /** Reads (or starts) a candidate's memory. */
  load: (candidateId: string) => void;
  /** Changes a candidate's memory and stores it. */
  update: (
    candidateId: string,
    change: (memory: PromptMemory, now: number) => PromptMemory,
  ) => void;
  tick: () => void;
};

/**
 * The prompt memory shared by the banner's pieces, so a Not now shows everywhere at once.
 * Storage itself lives in `prompt-memory.ts`.
 */
export const usePromptStore = create<PromptStore>((set, get) => ({
  memories: {},
  now: null,
  load: (candidateId) => {
    const now = Date.now();
    const memory = get().memories[candidateId] ?? loadMemory(candidateId, now);
    set((state) => ({ memories: { ...state.memories, [candidateId]: memory }, now }));
  },
  update: (candidateId, change) => {
    const current = get().memories[candidateId];
    if (!current) return;
    const now = Date.now();
    const next = change(current, now);
    if (next !== current) saveMemory(candidateId, next);
    set((state) => ({ memories: { ...state.memories, [candidateId]: next }, now }));
  },
  tick: () => set({ now: Date.now() }),
}));

/** Tests only: forget what was read. */
export function resetPromptStore(): void {
  usePromptStore.setState({ memories: {}, now: null });
}
