'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';

/** One query value, shaped like a page's `searchParams`: absent, once, or repeated. */
export type SearchParamValue = string | string[] | undefined;

export type RouteSearchParams = Readonly<Record<string, SearchParamValue>>;

/** `?tab=a&tab=b&q=x` as `{ tab: ['a', 'b'], q: 'x' }`, the shape the parse helpers take. */
export function toRouteSearchParams(params: URLSearchParams): RouteSearchParams {
  const result: Record<string, SearchParamValue> = {};
  for (const key of new Set(params.keys())) {
    const values = params.getAll(key);
    result[key] = values.length === 1 ? values[0] : values;
  }
  return result;
}

/** The address a page last wrote with `replaceUrlInPlace` (path and query). */
let lastWrittenUrl: string | null = null;

function pathAndQuery(pathname: string, search: string): string {
  return `${pathname}?${search}`;
}

/**
 * Keeps a page's own state in the address (a tab, a search) without a navigation. Pages read
 * the address with `useRouteSearchParams`, which ignores these writes: only a real navigation
 * to other parameters starts the page afresh.
 */
export function replaceUrlInPlace(url: string): void {
  window.history.replaceState(null, '', url);
  const written = new URL(url, window.location.href);
  lastWrittenUrl = pathAndQuery(written.pathname, written.searchParams.toString());
}

/**
 * The page's query parameters, read in the browser so the page itself can be built once and
 * served static. Changes when a navigation brings other parameters; a page writing its own
 * state with `replaceUrlInPlace` keeps what it had.
 */
export function useRouteSearchParams(): RouteSearchParams {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [shown, setShown] = useState(search);
  if (search !== shown && pathAndQuery(pathname, search) !== lastWrittenUrl) setShown(search);
  return useMemo(() => toRouteSearchParams(new URLSearchParams(shown)), [shown]);
}
