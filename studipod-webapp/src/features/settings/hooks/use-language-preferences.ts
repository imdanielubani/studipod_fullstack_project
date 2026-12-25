'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import type { AccountPreferences, AccountPreferencesChange } from '../api/account';
import {
  isSameLanguage,
  PREFERENCES_QUERY_KEY,
  type LanguageChoices,
} from '../lib/language-preferences';
import { useSettingsStore } from '../lib/settings-store';

import { accountApi, useAccountPreferences, useIsAccountLive } from './use-cookie-choices';

/** The account's choices as Settings holds them. */
export function languageOf(preferences: AccountPreferences): LanguageChoices {
  return {
    app: preferences.language,
    dateFormat: preferences.dateFormat,
    timeFormat: preferences.timeFormat,
    weekStart: preferences.weekStart,
  };
}

/** Takes the account's choices, unless they're what is already shown. */
function show(language: LanguageChoices): void {
  const store = useSettingsStore.getState();
  if (!isSameLanguage(store.language, language)) store.update('language', language);
}

/**
 * Loads the signed-in candidate's Language & region choices (`GET /account/preferences`)
 * and applies them to every date and time in the app. Until they arrive, this browser's copy
 * (or the defaults) shows. The built-in sample has no API: its choices stay in this browser.
 * Used once, by ClockFormatBoundary.
 */
export function useAccountLanguageSync(): void {
  const isLive = useIsAccountLive();
  const query = useAccountPreferences(isLive);
  const data = isLive ? query.data : undefined;
  useEffect(() => {
    if (data) show(languageOf(data));
  }, [data]);
}

const changeOf = (patch: Partial<LanguageChoices>): AccountPreferencesChange => ({
  ...(patch.app ? { language: patch.app } : {}),
  ...(patch.dateFormat ? { dateFormat: patch.dateFormat } : {}),
  ...(patch.timeFormat ? { timeFormat: patch.timeFormat } : {}),
  ...(patch.weekStart ? { weekStart: patch.weekStart } : {}),
});

/**
 * Saves a Language & region change: it shows at once, is sent to the account, and goes back
 * if it can't be saved (resolves false). Without an account (the sample) it is kept here.
 */
export function useSaveLanguage(): (patch: Partial<LanguageChoices>) => Promise<boolean> {
  const isLive = useIsAccountLive();
  const queryClient = useQueryClient();
  return async (patch) => {
    const store = useSettingsStore.getState();
    const before = store.language;
    store.update('language', patch);
    if (!isLive) return true;

    const key = PREFERENCES_QUERY_KEY;
    const previous = queryClient.getQueryData<AccountPreferences>(key);
    // A load still on its way would overwrite the change.
    void queryClient.cancelQueries({ queryKey: key });
    if (previous)
      queryClient.setQueryData<AccountPreferences>(key, { ...previous, ...changeOf(patch) });
    try {
      const saved = await (await accountApi()).updatePreferences(changeOf(patch));
      queryClient.setQueryData(key, saved);
      return true;
    } catch {
      // Back to how it was, for the fields this change touched (a later change stays).
      const current = useSettingsStore.getState().language;
      const restored = { ...current };
      for (const field of Object.keys(patch) as (keyof LanguageChoices)[]) {
        if (current[field] === patch[field]) Object.assign(restored, { [field]: before[field] });
      }
      useSettingsStore.getState().update('language', restored);
      if (previous) queryClient.setQueryData(key, previous);
      void queryClient.invalidateQueries({ queryKey: key });
      return false;
    }
  };
}
