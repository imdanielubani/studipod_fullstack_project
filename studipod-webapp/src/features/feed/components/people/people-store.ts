import { create } from 'zustand';

import { MY_EXAMS } from '../../lib/sample-feed';

/**
 * The exams Suggested for you matches people by (Edit my exams). Kept in memory for this
 * visit only, like the rest of the Feed; a reload starts from the sample account's exams.
 */
type SuggestionExamsState = {
  exams: readonly string[];
  setExams: (exams: readonly string[]) => void;
};

export const useSuggestionExams = create<SuggestionExamsState>((set) => ({
  exams: MY_EXAMS,
  setExams: (exams) => set({ exams: [...exams] }),
}));
