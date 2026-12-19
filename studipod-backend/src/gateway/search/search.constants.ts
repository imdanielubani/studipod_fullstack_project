/** What Search can look through, in the order the webapp shows the sections. */
export const SEARCH_TYPES = ['people', 'posts', 'exams', 'groups', 'sessions', 'chats'] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];

export const SEARCH_RULES = {
  /** Shorter searches are refused: two letters already narrow names well. */
  minLength: 2,
  maxLength: 100,
  /** Results per section: the search pop-up shows 5. */
  defaultLimit: 5,
  maxLimit: 20,
  /**
   * The most matches read per section before ranking. Results are ranked in memory (exact
   * name first), so "Show more" pages through these; a wider search needs more words.
   */
  scanLimit: 100,
} as const;
