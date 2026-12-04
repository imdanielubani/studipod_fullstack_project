import { create } from 'zustand';

import { SAMPLE_MY_EXAM_IDS } from './directory-exams';

type MyExamIdsState = {
  ids: readonly string[];
  add: (id: string) => void;
  remove: (id: string) => void;
};

/**
 * Which directory exams are in My exams, shared by the directory list and an exam's detail
 * page so adding on one shows on the other. Sample state in memory only: it is never sent
 * or stored, and a reload starts again from the sample account.
 */
export const useMyExamIds = create<MyExamIdsState>((set) => ({
  ids: SAMPLE_MY_EXAM_IDS,
  add: (id) => set((state) => (state.ids.includes(id) ? state : { ids: [...state.ids, id] })),
  // The last exam can't be removed (design rule), so the store refuses it too.
  remove: (id) =>
    set((state) =>
      state.ids.length <= 1 ? state : { ids: state.ids.filter((entry) => entry !== id) },
    ),
}));

/** Back to the sample account, for tests and the review previews. */
export function resetMyExamIds(ids: readonly string[] = SAMPLE_MY_EXAM_IDS): void {
  useMyExamIds.setState({ ids });
}
