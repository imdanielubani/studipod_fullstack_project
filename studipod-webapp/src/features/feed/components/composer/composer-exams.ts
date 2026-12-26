'use client';

import type { ApiPostingStatus } from '../../api';
import { usePostingStatusQuery, useRefreshFeed } from '../../hooks/use-feed-queries';

/** What the composer needs from the API. */

const NO_EXAMS: readonly { id: string; name: string }[] = [];

/** The candidate's posting status (undefined until loaded). */
export function usePostingStatus(): ApiPostingStatus | undefined {
  return usePostingStatusQuery().data;
}

/** My exams with their ids, for sharing to "Exam candidates". */
export function useMyExams(): readonly { id: string; name: string }[] {
  return usePostingStatus()?.exams ?? NO_EXAMS;
}

/** My exams by name, for "Exam candidates". */
export function useMyExamNames(): readonly string[] {
  return useMyExams().map((exam) => exam.name);
}

/** Reloads the Feed's lists after sharing. */
export const useRefreshAfterShare: () => () => void = useRefreshFeed;

/**
 * The ids a post is shared with: the chosen exams by name, or your first exam when none
 * is named (the default). Names not in My exams are left out.
 */
export function examIdsFor(
  names: readonly string[],
  exams: readonly { id: string; name: string }[],
): string[] {
  const ids = names.flatMap((name) => {
    const exam = exams.find((entry) => entry.name === name);
    return exam ? [exam.id] : [];
  });
  if (ids.length > 0) return ids;
  return exams[0] ? [exams[0].id] : [];
}
