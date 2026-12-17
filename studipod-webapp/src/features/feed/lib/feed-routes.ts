import type { Route } from 'next';

import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';

import { ME_ID } from './sample-feed';

/** Every Feed destination. Profiles of other people live under /people; yours is /profile. */
export const FEED_ROUTES = {
  feed: SHELL_ROUTES.feed,
  reels: '/feed/reels' as Route,
  partnerReels: '/feed/reels?tab=partners' as Route,
  search: '/feed/search' as Route,
  suggested: '/feed/suggested' as Route,
  myProfile: SHELL_ROUTES.profile,
} as const;

export function profileHref(personId: string): Route {
  return personId === ME_ID
    ? SHELL_ROUTES.profile
    : (`/people/${encodeURIComponent(personId)}` as Route);
}

/** A post on its own page (links copied from Share open here). */
export function postHref(postId: string): Route {
  return `/feed/posts/${encodeURIComponent(postId)}` as Route;
}

/** A partner's reels, full screen, starting with this person. */
export function partnerReelsHref(personId: string): Route {
  return `/feed/reels/partners/${encodeURIComponent(personId)}` as Route;
}
