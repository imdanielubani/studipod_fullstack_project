'use client';

import { useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const noSubscription = () => () => undefined;

/**
 * Renders its children at the end of <body> instead of in place. For popups that hold their
 * own <form> but are opened from inside another form (an onboarding step): HTML doesn't
 * allow a form inside a form. Nothing renders on the server or during hydration.
 */
export function BodyPortal({ children }: { children: ReactNode }) {
  const isClient = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
  return isClient ? createPortal(children, document.body) : null;
}
