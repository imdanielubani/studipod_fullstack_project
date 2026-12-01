import type { Route } from 'next';

/**
 * Destinations used outside their own feature. Log in and Home are typed as routes ahead
 * of their screens, which are built next; until then they resolve to the not-found page.
 */
export const ROUTES = {
  splash: '/',
  login: '/login' as Route,
  home: '/home' as Route,
} as const satisfies Record<string, Route>;
