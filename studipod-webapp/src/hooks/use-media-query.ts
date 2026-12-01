import { useCallback, useSyncExternalStore } from 'react';

/** Tailwind's `md` breakpoint: tablet and desktop layouts start here. */
export const TABLET_UP = '(min-width: 768px)';

/**
 * Whether a CSS media query matches, kept in sync as the window changes. The server cannot
 * know, so it renders with `serverValue` and the client corrects it after hydration.
 */
export function useMediaQuery(query: string, serverValue = true): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}
