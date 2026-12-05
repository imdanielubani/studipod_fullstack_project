import { create } from 'zustand';

type RecentlyAddedState = {
  ids: readonly string[];
  add: (id: string) => void;
  forget: (id: string) => void;
};

/**
 * Exams added from the Exam directory since the page loaded: My exams marks them "New".
 * Memory only, never stored: a reload clears it.
 */
export const useRecentlyAdded = create<RecentlyAddedState>((set) => ({
  ids: [],
  add: (id) => set((state) => (state.ids.includes(id) ? state : { ids: [...state.ids, id] })),
  forget: (id) => set((state) => ({ ids: state.ids.filter((entry) => entry !== id) })),
}));
