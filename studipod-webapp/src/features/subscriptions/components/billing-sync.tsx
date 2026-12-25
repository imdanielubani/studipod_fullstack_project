'use client';

import { useEffect } from 'react';

import { useSessionStore } from '@/stores/session-store';

import { useBillingMe } from '../hooks/use-billing';
import { shellBillingOf, useBillingSummaryStore } from '../lib/billing-summary';

/**
 * Mounted once by the app frame: keeps the plan the frame shows (sidebar, banner, Settings)
 * in step with `GET /billing/me`, which Plan & billing and checkout refresh too.
 */
export function BillingSync() {
  const isSignedIn = useSessionStore((state) => state.session !== null);
  const { data } = useBillingMe({ enabled: isSignedIn });
  useEffect(() => {
    useBillingSummaryStore.getState().setSummary(isSignedIn && data ? shellBillingOf(data) : null);
  }, [data, isSignedIn]);
  return null;
}
