import {
  FEED_PEOPLE,
  FEED_POSTS,
  findFeedPerson,
  PROFILE_POSTS,
  SUGGESTED_FROM_EVERYONE,
  SUGGESTED_FROM_PARTNERS,
} from '../../lib/sample-feed';
import type { FeedPerson, FeedPost } from '../../lib/types';

/**
 * Search and Suggested for you (design 20B · Feed, section 9). Pure functions over the
 * sample people and posts, so the pages and their tests share one set of rules.
 */

type Flags = Readonly<Record<string, true>>;

/** Where a suggestion comes from: your study partners' circles, or all of StudiPod. */
export type SuggestionSource = 'partners' | 'everyone';
export const SUGGESTION_SOURCES: readonly SuggestionSource[] = ['partners', 'everyone'];

export type Suggestions = Readonly<Record<SuggestionSource, readonly FeedPerson[]>>;

type SuggestionInput = {
  /** Your exams: suggestions match by exam only. */
  exams: readonly string[];
  /** Blocked people never show up. */
  blocked: Flags;
};

/**
 * People to suggest: only those preparing for one of your exams, never your study partners,
 * never anyone you had already asked to be partners before this visit, never anyone blocked.
 * People you ask during this visit stay, showing Requested.
 */
export function suggestionsFor({ exams, blocked }: SuggestionInput): Suggestions {
  const examSet = new Set(exams.map((exam) => exam.toLowerCase()));
  const pick = (ids: readonly string[]) =>
    ids
      .map((id) => findFeedPerson(id))
      .filter((entry): entry is FeedPerson => entry !== undefined)
      .filter(
        (entry) =>
          entry.relationship === 'none' &&
          !blocked[entry.id] &&
          examSet.has(entry.exam.toLowerCase()),
      );
  return { partners: pick(SUGGESTED_FROM_PARTNERS), everyone: pick(SUGGESTED_FROM_EVERYONE) };
}

/** `?from=partners|everyone` on Suggested for you; anything else shows both. */
export type SuggestionFilter = 'all' | SuggestionSource;

export function parseSuggestionFilter(value: string | string[] | undefined): SuggestionFilter {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === 'partners' || raw === 'everyone' ? raw : 'all';
}

/** Design states of Suggested for you reachable with `?preview=`. */
export const SUGGESTED_PREVIEWS = ['default', 'loading', 'empty', 'error', 'edit'] as const;
export type SuggestedPreview = (typeof SUGGESTED_PREVIEWS)[number];

export function parseSuggestedPreview(value: string | string[] | undefined): SuggestedPreview {
  const raw = Array.isArray(value) ? value[0] : value;
  return (SUGGESTED_PREVIEWS as readonly string[]).includes(raw ?? '')
    ? (raw as SuggestedPreview)
    : 'default';
}

/** Exams you can add in Edit my exams, with how many candidates prepare for each. */
export type ExamOption = { name: string; candidates: number };
export const EXAM_CATALOGUE: readonly ExamOption[] = [
  { name: 'Final FRCA', candidates: 1240 },
  { name: 'Primary FRCA', candidates: 2310 },
  { name: 'MRCP Part 1', candidates: 3880 },
  { name: 'MRCS Part A', candidates: 2105 },
  { name: 'PLAB 1', candidates: 5420 },
  { name: 'USMLE Step 1', candidates: 8960 },
  { name: 'AWS Solutions Architect', candidates: 1870 },
  { name: 'GPhC Registration Assessment', candidates: 960 },
  { name: 'ACCA Strategic Professional', candidates: 2740 },
];

export function filterExams(query: string): readonly ExamOption[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return EXAM_CATALOGUE;
  return EXAM_CATALOGUE.filter((exam) => exam.name.toLowerCase().includes(needle));
}

/** Search tabs (design "Search results (Top)"): Top, People and Posts. */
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

type SearchInput = {
  query: string;
  /** Your posts (the sample ones and any shared during this visit). */
  myPosts: readonly FeedPost[];
  blocked: Flags;
  hidden: Flags;
  deleted: Flags;
};

const includes = (value: string, needle: string) => value.toLowerCase().includes(needle);

/**
 * Searches people (name, exam, profession, bio) and posts (caption, author, their exam) as
 * you type. Blocked people and their posts, hidden posts and deleted posts never show.
 */
export function searchFeed({
  query,
  myPosts,
  blocked,
  hidden,
  deleted,
}: SearchInput): SearchResults {
  const needle = query.trim().toLowerCase();
  if (!needle) return { people: [], posts: [], postAuthorIds: new Set() };
  const posts = [...myPosts, ...FEED_POSTS, ...PROFILE_POSTS].filter((post) => {
    if (blocked[post.authorId] || hidden[post.id] || deleted[post.id]) return false;
    const author = findFeedPerson(post.authorId);
    return (
      includes(post.caption, needle) ||
      (author !== undefined && (includes(author.name, needle) || includes(author.exam, needle)))
    );
  });
  const captionAuthors = new Set(
    posts.filter((post) => includes(post.caption, needle)).map((post) => post.authorId),
  );
  const matchesDirectly = (entry: FeedPerson) =>
    [entry.name, entry.exam, entry.profession, entry.bio].some((field) => includes(field, needle));
  const people = FEED_PEOPLE.filter(
    (entry) => !blocked[entry.id] && (matchesDirectly(entry) || captionAuthors.has(entry.id)),
  );
  const postAuthorIds = new Set(
    people.filter((entry) => !matchesDirectly(entry)).map((entry) => entry.id),
  );
  // Name matches first, then partners, then everyone else; within each, people whose
  // profile mentions it before people who only posted about it.
  const rank = (entry: FeedPerson) =>
    (includes(entry.name, needle) ? 0 : 4) +
    (entry.relationship === 'partner' ? 0 : 2) +
    (postAuthorIds.has(entry.id) ? 1 : 0);
  const sortedPeople = [...people].sort((a, b) => rank(a) - rank(b));
  return { people: sortedPeople, posts, postAuthorIds };
}

/** Words worth suggesting when nothing matches: exams, names and topics from the sample. */
const SEARCH_TERMS: readonly string[] = [
  ...new Set([
    ...FEED_PEOPLE.map((entry) => entry.exam),
    ...FEED_PEOPLE.map((entry) => entry.name),
    'pharmacology',
    'pharmacokinetics',
    'drug doses',
    'oxygen cascade',
    'ultrasound',
    'Doppler',
    'cardiac output',
    'flashcards',
    'mock oral',
    'physiology',
    'anatomy',
  ]),
];

/** Broader topics worth offering next to a close spelling. */
const RELATED_TERMS: Readonly<Record<string, readonly string[]>> = {
  pharmacokinetics: ['drug doses'],
  pharmacology: ['drug doses'],
  ultrasound: ['Doppler'],
  physiology: ['oxygen cascade', 'cardiac output'],
};

/** Edits needed to turn one word into another (insert, delete or change a letter). */
export function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current.push(
        Math.min((previous[j] ?? 0) + 1, (current[j - 1] ?? 0) + 1, (previous[j - 1] ?? 0) + cost),
      );
    }
    previous = current;
  }
  return previous[b.length] ?? 0;
}

const MAX_SUGGESTED_TERMS = 3;

/** "Did you mean": the closest terms to a search that found nothing (a few, best first). */
export function suggestTerms(query: string): readonly string[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const limit = Math.max(2, Math.ceil(needle.length / 2));
  const spelled = SEARCH_TERMS.map((term) => {
    const word = term.toLowerCase();
    const prefix = word.slice(0, needle.length);
    const distance = Math.min(editDistance(needle, word), editDistance(needle, prefix) + 1);
    return { term, distance };
  })
    .filter((entry) => entry.distance <= limit)
    .sort((a, b) => a.distance - b.distance || a.term.localeCompare(b.term))
    .map((entry) => entry.term);
  // Then a broader topic for the closest word (design: pharmacokinetics, pharmacology, drug doses).
  const related = spelled.flatMap((term) => RELATED_TERMS[term] ?? []);
  return [...new Set([...spelled, ...related])].slice(0, MAX_SUGGESTED_TERMS);
}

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
  return FEED_PEOPLE.some((entry) => entry.name.toLowerCase() === needle);
}
