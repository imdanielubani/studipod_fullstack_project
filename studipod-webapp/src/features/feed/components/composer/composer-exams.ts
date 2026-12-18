'use client';

import { isFeedLive, type ApiPostingStatus } from '../../api';
import { usePostingStatusQuery, useRefreshFeed } from '../../hooks/use-feed-queries';
import { MY_EXAMS } from '../../lib/sample-feed';

/**
 * What the composer needs from the API. Whether the Feed is live is fixed for the build, so
 * each hook is chosen once here: the sample never reaches react-query.
 */
const IS_LIVE = isFeedLive();

const NO_EXAMS: readonly { id: string; name: string }[] = [];
const noRefresh = () => undefined;

/** The candidate's posting status with the API (undefined until loaded, or on the sample). */
export const usePostingStatus: () => ApiPostingStatus | undefined = IS_LIVE
  ? () => usePostingStatusQuery().data
  : () => undefined;

/** My exams with their ids, for sharing to "Exam candidates" (none on the sample). */
export function useMyExams(): readonly { id: string; name: string }[] {
  return usePostingStatus()?.exams ?? NO_EXAMS;
}

/** My exams by name, for "Exam candidates": the API's, or the sample's. */
export function useMyExamNames(): readonly string[] {
  const exams = useMyExams();
  return IS_LIVE ? exams.map((exam) => exam.name) : MY_EXAMS;
}

/** Reloads the Feed's lists after sharing (nothing to reload on the sample). */
export const useRefreshAfterShare: () => () => void = IS_LIVE ? useRefreshFeed : () => noRefresh;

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
