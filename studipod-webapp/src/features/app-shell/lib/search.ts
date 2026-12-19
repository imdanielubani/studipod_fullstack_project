import type { Route } from 'next';

import type { AvatarTone } from '../components/avatar';
import type { ShellIconName } from '../components/shell-icon';
import { SHELL_ROUTES } from './navigation';

/**
 * Search sections in the order they show. People, posts, exams, groups, sessions and chats
 * come from the server; pages, help and actions are found on the device; resources exist only in
 * the built-in examples.
 */
export const SEARCH_SECTIONS = [
  'people',
  'posts',
  'exams',
  'groups',
  'sessions',
  'chats',
  'resources',
  'pages',
  'help',
  'actions',
] as const;
export type SearchSection = (typeof SEARCH_SECTIONS)[number];

export type SearchResult = {
  id: string;
  section: SearchSection;
  label: string;
  /** A muted detail after the label: their exam, the exam body, a session's subject. */
  subtitle?: string;
  href: Route;
  /** People show their photo (else initials); everything else an icon. */
  avatar?: { initials: string; tone: AvatarTone; photoUrl?: string | null };
  icon?: ShellIconName;
  /** Posts: a small preview of the photo or the reel's cover, after the label. */
  thumbnailUrl?: string | null;
};

/**
 * Example results for development and tests without an API: the pop-up and the Search page
 * filter these on the device. With the API, people, groups and the rest come from the server.
 */
export const SAMPLE_SEARCH_RESULTS: readonly SearchResult[] = [
  {
    id: 'p-sk',
    section: 'people',
    label: 'Sarah Kelly · Pharmacology, Physiology',
    href: SHELL_ROUTES.partners,
    avatar: { initials: 'SK', tone: 'rose' },
  },
  {
    id: 'p-mt',
    section: 'people',
    label: 'Maya Thompson · Pharmacology',
    href: SHELL_ROUTES.partners,
    avatar: { initials: 'MT', tone: 'green' },
  },
  {
    id: 'g-pharm',
    section: 'groups',
    label: 'Final FRCA Pharmacology circle',
    href: SHELL_ROUTES.groups,
    icon: 'groups',
  },
  {
    id: 'r-soe',
    section: 'resources',
    label: 'Pharmacology SOE question list',
    href: SHELL_ROUTES.resources,
    icon: 'folder',
  },
  {
    id: 'a-book',
    section: 'actions',
    label: 'Book a Pharmacology session',
    href: SHELL_ROUTES.sessions,
    icon: 'calendar',
  },
  {
    id: 'a-availability',
    section: 'actions',
    label: 'Add availability',
    href: SHELL_ROUTES.availability,
    icon: 'clock',
  },
];

/** Lower case without accents, so "chloe" finds "Chloé". */
export function normaliseSearch(text: string): string {
  return text
    .toLocaleLowerCase('en-GB')
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '');
}

/** The words of a search, normalised, each once. */
export function searchWords(query: string): string[] {
  return [...new Set(normaliseSearch(query).split(/\s+/).filter(Boolean))];
}

/** Every word of the query appears in the text (any case, accents ignored). */
export function matchesSearch(text: string, query: string): boolean {
  const words = searchWords(query);
  const haystack = normaliseSearch(text);
  return words.length > 0 && words.every((word) => haystack.includes(word));
}

/** Results in section order, keeping each section's own order. */
export function inSectionOrder(results: readonly SearchResult[]): SearchResult[] {
  return SEARCH_SECTIONS.flatMap((section) => results.filter((r) => r.section === section));
}

/** Results whose label (or detail) contains every word of the query, in section order. */
export function searchResults(
  query: string,
  results: readonly SearchResult[] = SAMPLE_SEARCH_RESULTS,
): readonly SearchResult[] {
  if (searchWords(query).length === 0) return [];
  return inSectionOrder(
    results.filter((result) => matchesSearch(`${result.label} ${result.subtitle ?? ''}`, query)),
  );
}

export type HighlightPart = { text: string; isMatch: boolean };

/**
 * The label cut into plain and matching parts, so what matched can stand out. Accents and
 * case are ignored, as when searching.
 */
export function highlightParts(text: string, query: string): HighlightPart[] {
  const words = searchWords(query);
  if (words.length === 0 || text === '') return [{ text, isMatch: false }];
  // Each original character's normalised form, so matches map back to the original text.
  const chars = [...text];
  let folded = '';
  const owner: number[] = [];
  chars.forEach((char, index) => {
    const plain = normaliseSearch(char);
    folded += plain;
    for (let i = 0; i < plain.length; i += 1) owner.push(index);
  });
  const marked = chars.map(() => false);
  for (const word of words) {
    let from = folded.indexOf(word);
    while (from !== -1) {
      for (let i = from; i < from + word.length; i += 1) {
        const index = owner[i];
        if (index !== undefined) marked[index] = true;
      }
      from = folded.indexOf(word, from + word.length);
    }
  }
  const parts: HighlightPart[] = [];
  chars.forEach((char, index) => {
    const isMatch = marked[index] ?? false;
    const last = parts.at(-1);
    if (last && last.isMatch === isMatch) last.text += char;
    else parts.push({ text: char, isMatch });
  });
  return parts;
}
