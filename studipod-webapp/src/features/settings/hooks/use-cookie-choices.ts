'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { sessionsSource } from '@/features/sessions/api';
import { useSessionStore } from '@/stores/session-store';

import type { AccountPreferences, ConsentSource } from '../api/account';
import { clearCookieChoices, readCookieChoices, type CookieChoices } from '../lib/cookie-choices';
import { PREFERENCES_QUERY_KEY } from '../lib/language-preferences';
import { useSettingsStore } from '../lib/settings-store';

/**
 * The account API, loaded when first needed: these hooks run on every page, so the rest of
 * the account settings code stays out of the first download.
 */
export async function accountApi() {
  const { loadAccountApi } = await import('../api/account');
  return loadAccountApi();
}

/** Signed in to the API: the choices are the account's. The sample keeps them here. */
export function useIsAccountLive(): boolean {
  const isSignedIn = useSessionStore((state) => state.session !== null);
  return isSignedIn && sessionsSource() !== 'sample';
}

/** The account's choices (the same query as Language & region), while signed in. */
export function useAccountPreferences(isLive: boolean) {
  return useQuery({
    queryKey: PREFERENCES_QUERY_KEY,
    queryFn: async () => (await accountApi()).preferences(),
    enabled: isLive,
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

const sameChoices = (a: CookieChoices, b: CookieChoices) =>
  a.analytics === b.analytics && a.preferences === b.preferences;

/** Candidates whose device choice was already offered to their account this page load. */
const adoptedFor = new Set<string>();

/**
 * Keeps this browser and the account in step once the account's choices load: an account
 * with a choice wins (this browser's copy follows it); an account without one takes the
 * choice made on this device before logging in, saved as `sign-in`. Used once, by the
 * cookie banner.
 */
export function useAccountCookieSync(): { isLive: boolean; account: AccountPreferences | null } {
  const isLive = useIsAccountLive();
  const candidateId = useSessionStore((state) => state.session?.candidate.id ?? null);
  const queryClient = useQueryClient();
  const query = useAccountPreferences(isLive);
  const account = isLive ? (query.data ?? null) : null;

  useEffect(() => {
    if (!account || !candidateId) return;
    const store = useSettingsStore.getState();
    if (account.cookies) {
      if (!store.hasCookieChoice || !sameChoices(store.cookies, account.cookies)) {
        store.update('cookies', account.cookies);
      }
      return;
    }
    const device = readCookieChoices();
    if (!device || adoptedFor.has(candidateId)) return;
    adoptedFor.add(candidateId);
    void (async () => {
      try {
        const saved = await (await accountApi()).saveCookieChoices(device, 'sign-in');
        queryClient.setQueryData(PREFERENCES_QUERY_KEY, saved);
      } catch {
        // This browser's choice still applies; the next page load offers it again.
        adoptedFor.delete(candidateId);
      }
    })();
  }, [account, candidateId, queryClient]);

  return { isLive, account };
}

/**
 * Saves cookie choices: they apply at once, go to the account when signed in (with where
 * they were made, for the consent history), and go back if they can't be saved (false).
 * Signed out, or in the sample, they stay in this browser.
 */
export function useSaveCookieChoices(): (
  choices: CookieChoices,
  source: ConsentSource,
) => Promise<boolean> {
  const isLive = useIsAccountLive();
  const queryClient = useQueryClient();
  return async (choices, source) => {
    const store = useSettingsStore.getState();
    const before = { cookies: store.cookies, hadChoice: store.hasCookieChoice };
    store.update('cookies', choices);
    if (!isLive) return true;
    void queryClient.cancelQueries({ queryKey: PREFERENCES_QUERY_KEY });
    try {
      const saved = await (await accountApi()).saveCookieChoices(choices, source);
      queryClient.setQueryData(PREFERENCES_QUERY_KEY, saved);
      return true;
    } catch {
      useSettingsStore.getState().update('cookies', before.cookies);
      if (!before.hadChoice) {
        clearCookieChoices();
        useSettingsStore.setState({ hasCookieChoice: false });
      }
      return false;
    }
  };
}

/** Tests: forget which candidates were offered this browser's choice. */
export function resetCookieAdoption(): void {
  adoptedFor.clear();
}
