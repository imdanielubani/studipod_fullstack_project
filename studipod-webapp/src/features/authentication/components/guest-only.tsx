'use client';

import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

import { afterLogInPath } from '@/constants/routes';
import { useSessionStore } from '@/stores/session-store';

import { loadAuthApi } from '../api';

/**
 * Log in, Sign up and Forgot password are for signed-out visitors. Someone already signed
 * in (in this tab, or through the refresh cookie) is sent on to Home, or onboarding until it
 * is finished. Checked once on arrival only, so the forms' own success navigation (Sign up →
 * Verify email) is never overridden. The form shows meanwhile; no session (or no answer)
 * changes nothing, so the visitor simply carries on.
 */
export function GuestOnly({ children }: { children: ReactNode }) {
  const router = useRouter();

  useEffect(() => {
    const existing = useSessionStore.getState().session;
    if (existing) {
      router.replace(afterLogInPath(existing.candidate, null));
      return;
    }
    const controller = new AbortController();
    // Not checkSession(): its "signed out" answer clears the store, which would undo a log in
    // or sign-up that finishes while this check is still on its way.
    loadAuthApi()
      .then((api) => api.refresh({ signal: controller.signal }))
      .then((session) => {
        if (controller.signal.aborted || useSessionStore.getState().session) return;
        useSessionStore.getState().setSession(session);
        router.replace(afterLogInPath(session.candidate, null));
      })
      .catch(() => undefined);
    return () => controller.abort();
    // Runs once per arrival on the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <>{children}</>;
}
