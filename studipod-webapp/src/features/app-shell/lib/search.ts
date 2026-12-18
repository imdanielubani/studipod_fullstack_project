import type { Route } from 'next';

import type { AvatarTone } from '../components/avatar';
import type { ShellIconName } from '../components/shell-icon';
import { SHELL_ROUTES } from './navigation';

export type SearchSection = 'partners' | 'groups' | 'resources' | 'actions';
export const SEARCH_SECTIONS: readonly SearchSection[] = [
  'partners',
  'groups',
  'resources',
  'actions',
];

export type SearchResult = {
  id: string;
  section: SearchSection;
  label: string;
  href: Route;
  /** Partners show their photo (else initials); everything else an icon. */
  avatar?: { initials: string; tone: AvatarTone; photoUrl?: string | null };
  icon?: ShellIconName;
};

/**
 * Example results from the design. Search has no API yet, so the palette and the phone
 * Search page filter these on the device until the search service exists.
 */
export const SAMPLE_SEARCH_RESULTS: readonly SearchResult[] = [
  {
    id: 'p-sk',
    section: 'partners',
    label: 'Sarah Kelly · Pharmacology, Physiology',
    href: SHELL_ROUTES.partners,
    avatar: { initials: 'SK', tone: 'rose' },
  },
  {
    id: 'p-mt',
    section: 'partners',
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

/** Results whose label contains every word of the query (case-insensitive), in section order. */
export function searchResults(
  query: string,
  results: readonly SearchResult[] = SAMPLE_SEARCH_RESULTS,
): readonly SearchResult[] {
  const words = query.trim().toLocaleLowerCase('en-GB').split(/\s+/).filter(Boolean);
  const matches = results.filter((result) => {
    const label = result.label.toLocaleLowerCase('en-GB');
    return words.every((word) => label.includes(word));
  });
  return SEARCH_SECTIONS.flatMap((section) => matches.filter((r) => r.section === section));
}
