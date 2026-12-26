import type { Route } from 'next';

import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';

import { ME_ID } from '../../lib/feed-people';
import type { FeedPerson } from '../../lib/types';

/** When someone sits their exam, for the About tab's date tile. */
export type ExamSitting = {
  /** "SEP", on the red date tile. */
  month: string;
  day: string;
  /** "Wed 15 Sep 2027". */
  date: string;
  /** Morning or afternoon, or passed for an exam they have already sat; left out when unknown. */
  time?: 'morning' | 'afternoon' | 'passed';
};

/** "Manchester, United Kingdom", "Lagos, Nigeria". */
export const placeOf = (person: FeedPerson): string =>
  person.country ? `${person.location}, ${person.country}` : person.location;

export const firstNameOf = (person: Pick<FeedPerson, 'name'>): string =>
  person.name.split(' ')[0] ?? person.name;

/** Shown on the first open of Followers and Following; Show more reveals the rest. */
export const CONNECTIONS_PAGE_SIZE = 6;

export function matchesName(person: FeedPerson, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return needle === '' || person.name.toLowerCase().includes(needle);
}

/** A person's collection, under their profile (yours under /profile). */
export function collectionHref(personId: string, collectionId: string): Route {
  const base =
    personId === ME_ID ? SHELL_ROUTES.profile : `/people/${encodeURIComponent(personId)}`;
  return `${base}/collections/${encodeURIComponent(collectionId)}` as Route;
}

/** Phones open Followers and Following as pages. */
export function connectionsHref(personId: string, list: 'followers' | 'following'): Route {
  const base =
    personId === ME_ID ? SHELL_ROUTES.profile : `/people/${encodeURIComponent(personId)}`;
  return `${base}/${list}` as Route;
}
