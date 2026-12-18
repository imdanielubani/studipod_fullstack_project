'use client';

import { QueryClientContext, type QueryClient } from '@tanstack/react-query';
import { useContext, useMemo } from 'react';

import { prefetchRouteData } from '../lib/route-prefetch';

/** Handlers for whatever the candidate is about to press: a touch, a hover or keyboard focus. */
export type IntentHandlers = {
  onPointerEnter: () => void;
  onPointerDown: () => void;
  onFocus: () => void;
};

/** What a link or button can ask the router for (the app router's own `prefetch`). */
type RoutePrefetcher = { prefetch: (href: string) => void };

/**
 * Runs `prefetch` with the app's query client the moment the candidate shows intent (finger
 * down, mouse over, keyboard focus), so a popup or page opens on data already on its way.
 * Without a query client (a test rendering one part alone) it does nothing.
 */
export function useQueryPrefetchOnIntent(
  prefetch: ((queryClient: QueryClient) => void) | null,
): IntentHandlers {
  const queryClient = useContext(QueryClientContext);
  return useMemo(() => {
    const start = () => {
      if (queryClient && prefetch) prefetch(queryClient);
    };
    return { onPointerEnter: start, onPointerDown: start, onFocus: start };
  }, [queryClient, prefetch]);
}

/**
 * Starts loading the page at `href` on intent: its first queries (see route-prefetch.ts) and,
 * when a `router` is given, the page itself. `<Link>` already prefetches its page, so only
 * buttons that navigate with `router.push` pass one.
 */
export function usePrefetchOnIntent(href: string | null, router?: RoutePrefetcher): IntentHandlers {
  const prefetch = useMemo(
    () =>
      href === null
        ? null
        : (queryClient: QueryClient) => {
            router?.prefetch(href);
            prefetchRouteData(queryClient, href);
          },
    [href, router],
  );
  return useQueryPrefetchOnIntent(prefetch);
}

/** Calls both handlers: the caller's own and the prefetch. */
export function withIntent<E>(
  own: ((event: E) => void) | undefined,
  intent: () => void,
): (event: E) => void {
  return (event) => {
    own?.(event);
    intent();
  };
}
