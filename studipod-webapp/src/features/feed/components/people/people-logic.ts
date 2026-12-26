import { useFeedCache } from '../../lib/feed-cache';
import type { FeedPerson, FeedPost } from '../../lib/types';

/**
 * Search and Suggested for you (design 20B · Feed, section 9): the shared types and pure
 * helpers the pages and their tests use.
 */

/** Where a suggestion comes from: your study partners' circles, or all of StudiPod. */
export type SuggestionSource = 'partners' | 'everyone';
export const SUGGESTION_SOURCES: readonly SuggestionSource[] = ['partners', 'everyone'];

export type Suggestions = Readonly<Record<SuggestionSource, readonly FeedPerson[]>>;

export const SEARCH_TABS = ['top', 'people', 'posts'] as const;
export type SearchTab = (typeof SEARCH_TABS)[number];

export function parseSearchTab(value: string | string[] | undefined): SearchTab {
  const raw = Array.isArray(value) ? value[0] : value;
  return (SEARCH_TABS as readonly string[]).includes(raw ?? '') ? (raw as SearchTab) : 'top';
}

export const searchTabId = (tab: SearchTab) => `feed-search-tab-${tab}`;
export const SEARCH_PANEL_ID = 'feed-search-panel';

export type SearchResults = {
  people: readonly FeedPerson[];
  posts: readonly FeedPost[];
  /** People who match only through what they posted ("posts about pharmacology"). */
  postAuthorIds: ReadonlySet<string>;
};

/** Splits text around every match of the search, so matches can be highlighted. */
export function splitMatches(
  text: string,
  query: string,
): readonly { text: string; isMatch: boolean }[] {
  const needle = query.trim();
  if (!needle) return [{ text, isMatch: false }];
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text
    .split(new RegExp(`(${escaped})`, 'gi'))
    .filter((part) => part.length > 0)
    .map((part) => ({ text: part, isMatch: part.toLowerCase() === needle.toLowerCase() }));
}

/** A recent search that is someone's name shows a person icon instead of the clock. */
export function isPersonName(value: string): boolean {
  const needle = value.trim().toLowerCase();
  return Object.values(useFeedCache.getState().people).some(
    (entry) => entry.name.toLowerCase() === needle,
  );
}
