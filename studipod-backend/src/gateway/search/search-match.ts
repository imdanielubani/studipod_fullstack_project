import { normalise } from '../../shared/helpers/search-text';

export { likeContains, normalise } from '../../shared/helpers/search-text';

/*
 * How Search matches and orders text: any case, accents ignored ("chloe" finds "Chloé"),
 * every word typed must appear. Exact names come first, then names starting with what was
 * typed, then names where each word starts a word, then names merely containing the words.
 */

/** The words of a search, normalised, in the order typed (duplicates dropped). */
export function searchWords(query: string): string[] {
  return [...new Set(normalise(query).split(/\s+/).filter(Boolean))];
}

/** Match quality: lower is better. */
export const MATCH_RANK = {
  exact: 0,
  startsWith: 1,
  wordStarts: 2,
  contains: 3,
} as const;

export type MatchRank = (typeof MATCH_RANK)[keyof typeof MATCH_RANK];

/** How well `text` matches the search, or null when a word is missing. */
export function matchRank(text: string, query: string): MatchRank | null {
  const words = searchWords(query);
  if (words.length === 0) return null;
  const haystack = normalise(text).replace(/\s+/g, ' ').trim();
  if (!words.every((word) => haystack.includes(word))) return null;
  const phrase = words.join(' ');
  if (haystack === phrase) return MATCH_RANK.exact;
  if (haystack.startsWith(phrase)) return MATCH_RANK.startsWith;
  const starts = haystack.split(/[\s\-–'’.,:;/()]+/).filter(Boolean);
  if (words.every((word) => starts.some((part) => part.startsWith(word)))) {
    return MATCH_RANK.wordStarts;
  }
  return MATCH_RANK.contains;
}

/** The best rank among several fields (a title, then other details), or null. */
export function bestRank(
  texts: readonly (string | null | undefined)[],
  query: string,
): MatchRank | null {
  let best: MatchRank | null = null;
  for (const text of texts) {
    if (!text) continue;
    const rank = matchRank(text, query);
    if (rank !== null && (best === null || rank < best)) best = rank;
  }
  return best;
}

/** Ranked rows in order: best match, then the caller's own order (stable). */
export function byRank<T>(rows: readonly { row: T; rank: MatchRank }[]): T[] {
  return rows
    .map((entry, index) => ({ ...entry, index }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.row);
}
