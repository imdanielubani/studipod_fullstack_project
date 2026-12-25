'use client';

import { SerwistProvider } from '@serwist/next/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { useEffect, useState, type ReactNode } from 'react';

import { Toaster } from '@/components/ui/toast';
import { InstallPromptCapture } from '@/features/app-prompts/components/install-prompt-capture';
import { PullToRefresh } from '@/features/app-shell/components/pull-to-refresh';
import { ClockFormatBoundary } from '@/features/settings/components/clock-format-boundary';
import { CookieBanner } from '@/features/settings/components/cookie-banner';
import { createQueryClient } from '@/lib/api/query-client';
import { useSessionStore } from '@/stores/session-store';

const isProduction = process.env.NODE_ENV === 'production';

/**
 * `pnpm dev:pwa` turns the service worker on in development, so push notifications and the
 * install and notification banners can be tried there; it never caches code files.
 */
const isDevelopmentWorker = !isProduction && process.env.NEXT_PUBLIC_DEV_SERVICE_WORKER === 'true';

/**
 * Client-side providers shared by every route.
 *
 * The service worker is registered in production builds, and in development only through
 * `pnpm dev:pwa`. Pages are never added
 * to its cache on navigation, and the app does not reload itself when the connection
 * returns, so unsaved input is not lost (docs/pwa/pwa-architecture.md).
 */
export function AppProviders({ children }: Readonly<{ children: ReactNode }>) {
  const [queryClient] = useState(createQueryClient);

  // Cached data belongs to one candidate: drop it whenever the signed-in account changes
  // (log out, delete account, another person signing in on the same device).
  useEffect(
    () =>
      useSessionStore.subscribe((state, previous) => {
        if (state.session?.candidate.id !== previous.session?.candidate.id) {
          queryClient.clear();
        }
      }),
    [queryClient],
  );

  return (
    <SerwistProvider
      swUrl={isDevelopmentWorker ? '/sw.js?dev' : '/sw.js'}
      disable={!isProduction && !isDevelopmentWorker}
      cacheOnNavigation={false}
      reloadOnOnline={false}
      options={{ scope: '/', type: 'classic' }}
    >
      <QueryClientProvider client={queryClient}>
        <InstallPromptCapture />
        <ClockFormatBoundary>{children}</ClockFormatBoundary>
        {/* Until a cookie choice exists (this browser's, or the account's once signed in). */}
        <CookieBanner />
        {/* Pull down from the top of any page to reload it (touch screens). */}
        <PullToRefresh />
        {isProduction ? null : <ReactQueryDevtools initialIsOpen={false} />}
        <Toaster />
      </QueryClientProvider>
    </SerwistProvider>
  );
}
