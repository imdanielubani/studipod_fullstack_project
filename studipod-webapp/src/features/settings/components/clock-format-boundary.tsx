'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Fragment, useEffect, useRef, type ReactNode } from 'react';

import { useAccountLanguageSync } from '../hooks/use-language-preferences';
import { PREFERENCES_QUERY_KEY } from '../lib/language-preferences';
import { useSettingsStore } from '../lib/settings-store';

const PREFERENCES_KEY = PREFERENCES_QUERY_KEY.join('/');

/**
 * Every date, time and week on screen follows Settings › Language & region: the 12- or
 * 24-hour clock, the date format and the first day of the week. This browser's copy is read
 * once the page has hydrated, then the signed-in account's own choices replace it. A change
 * redraws what is inside, and fetches data again so times worked out when it arrived
 * (message times, session timelines) follow it too.
 */
export function ClockFormatBoundary({ children }: Readonly<{ children: ReactNode }>) {
  const queryClient = useQueryClient();
  const { timeFormat, dateFormat, weekStart } = useSettingsStore((state) => state.language);
  const shown = `${timeFormat}|${dateFormat}|${weekStart}`;
  const shownBefore = useRef(shown);

  useEffect(() => {
    useSettingsStore.getState().loadCachedLanguage();
  }, []);
  useAccountLanguageSync();

  useEffect(() => {
    if (shownBefore.current === shown) return;
    shownBefore.current = shown;
    // Not the choices themselves: a load racing a save could bring the old ones back.
    void queryClient.invalidateQueries({
      predicate: (query) => query.queryKey.join('/') !== PREFERENCES_KEY,
    });
  }, [shown, queryClient]);

  return <Fragment key={shown}>{children}</Fragment>;
}
