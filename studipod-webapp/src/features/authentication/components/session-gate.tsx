'use client';

import type { Route } from 'next';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';

import { LOGIN_REASONS, ROUTES } from '@/constants/routes';
import { AppIconView, LaunchBackdrop } from '@/features/splash/components/app-icon-view';
import { SplashView } from '@/features/splash/components/splash-view';
import { useLaunchStatus } from '@/features/splash/hooks/use-launch-status';
import { hasLaunched, markLaunched } from '@/features/splash/lib/launch-memory';
import { useSessionStore } from '@/stores/session-store';

import { checkSession } from '../api/check-session';
import type { Session } from '../api/contract';
import { loadAuthApi } from '../api';

/** Renew this long before the access token expires, so requests never meet an expired one. */
export const RENEW_BEFORE_EXPIRY_MS = 60_000;
/** Longest timer browsers keep reliably (about 24 days). */
const MAX_TIMER_MS = 2_147_483_647;

/** Log in, coming back to `path` afterwards; says the session expired when it did. */
export function logInPathFor(path: string, isExpired: boolean): Route {
  const params = new URLSearchParams();
  if (isExpired) params.set('reason', LOGIN_REASONS.sessionExpired);
  if (path && path !== '/') params.set('next', path);
  const query = params.toString();
  return (query ? `${ROUTES.login}?${query}` : ROUTES.login) as Route;
}

function currentPath(pathname: string): string {
  return `${pathname}${typeof window === 'undefined' ? '' : window.location.search}`;
}

/**
 * Guards the signed-in pages (app, onboarding, verify email).
 * - Session in memory: the page shows straight away, and the session is renewed a minute
 *   before its access token expires.
 * - None yet (a reload or a link opened directly): the session is restored from the HttpOnly
 *   cookie (`POST /auth/refresh`), retrying network problems; signed out goes to Log in and
 *   comes back here afterwards. The splash shows only when the app opens: a reload of a tab
 *   that already opened shows the animated app icon instead (the splash still shows a slow
 *   or missing connection).
 * - The session ends while here: expired goes to Log in with "You’ve been logged out";
 *   logging out is left to the log-out flow, which already navigates.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const session = useSessionStore((state) => state.session);
  const storedEndReason = useSessionStore((state) => state.endReason);
  const endings = useSessionStore((state) => state.endings);
  // An ending from before this page opened (Back after logging out) means nothing here:
  // only an ending that happens while the page is open does.
  const [endingsOnArrival] = useState(endings);
  const endReason = endings === endingsOnArrival ? null : storedEndReason;

  useEffect(() => {
    if (!session && endReason === 'expired') {
      router.replace(logInPathFor(currentPath(pathname), true));
    }
  }, [session, endReason, pathname, router]);

  useSessionRenewal(session);
  useEffect(() => {
    if (session) markLaunched();
  }, [session]);

  if (session) return <>{children}</>;
  // Leaving for Log in: show nothing rather than a page without its candidate.
  if (endReason) return null;
  return (
    <SessionCheck onSignedOut={() => router.replace(logInPathFor(currentPath(pathname), false))} />
  );
}

const noSubscription = () => () => {};

/**
 * Whether the app already opened in this tab; null on the server and while hydrating,
 * when only the browser tab knows. Both answers start from the same brand-dark backdrop.
 */
function useHasLaunched(): boolean | null {
  return useSyncExternalStore<boolean | null>(noSubscription, hasLaunched, () => null);
}

/** While the session is restored; the store is filled when one is found. */
function SessionCheck({ onSignedOut }: { onSignedOut: () => void }) {
  const isReopen = useHasLaunched();
  const { phase, retry } = useLaunchStatus({
    checkSession,
    onResolved: (session) => {
      if (!session) onSignedOut();
    },
  });
  if (isReopen === null) return <LaunchBackdrop />;
  // A reload of a tab that already opened: the app icon while the session is restored.
  if (isReopen && (phase === 'launch' || phase === 'loading')) return <AppIconView />;
  return <SplashView phase={phase} year={new Date().getFullYear()} onRetry={retry} />;
}

/** Renews the session shortly before its access token expires. */
function useSessionRenewal(session: Session | null): void {
  const expiresAt = session?.accessTokenExpiresAt;

  useEffect(() => {
    if (!expiresAt) return;
    const delay = Date.parse(expiresAt) - Date.now() - RENEW_BEFORE_EXPIRY_MS;
    const timer = setTimeout(
      () => {
        // A refusal ends the session inside renew() (and the gate sends the candidate to
        // Log in); a network problem is left to the next request, which renews on a 401.
        void loadAuthApi()
          .then((api) => api.renew())
          .catch(() => undefined);
      },
      Math.min(Math.max(delay, 0), MAX_TIMER_MS),
    );
    return () => clearTimeout(timer);
  }, [expiresAt]);
}
