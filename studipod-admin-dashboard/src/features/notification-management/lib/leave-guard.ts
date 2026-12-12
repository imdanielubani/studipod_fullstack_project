'use client';

import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { useUnsavedChangesWarning } from '@/features/email-settings/lib/hooks';

/**
 * While there are unsaved changes, links inside the console (sidebar, breadcrumb, tabs)
 * ask first instead of leaving, and closing or reloading the tab asks the browser.
 */
export function useLeaveGuard(hasChanges: boolean) {
  const router = useRouter();
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  useUnsavedChangesWarning(hasChanges);

  useEffect(() => {
    if (!hasChanges) return undefined;
    const intercept = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.('a[href]');
      if (!(anchor instanceof HTMLAnchorElement) || anchor.target === '_blank') return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      const next = `${url.pathname}${url.search}`;
      if (next === `${window.location.pathname}${window.location.search}`) return;
      event.preventDefault();
      event.stopPropagation();
      setLeaveTo(next);
    };
    document.addEventListener('click', intercept, true);
    return () => document.removeEventListener('click', intercept, true);
  }, [hasChanges]);

  return {
    isAsking: leaveTo !== null,
    /** Ask before going to `href` (for buttons that navigate). */
    ask: (href: string) => (hasChanges ? setLeaveTo(href) : router.push(href as Route)),
    stay: () => setLeaveTo(null),
    leave: () => {
      const target = leaveTo;
      setLeaveTo(null);
      if (target) router.push(target as Route);
    },
  };
}
