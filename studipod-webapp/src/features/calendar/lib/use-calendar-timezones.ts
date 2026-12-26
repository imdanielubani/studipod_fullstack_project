'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import type { AccountPreferences } from '@/features/settings/api/account';
import {
  accountApi,
  useAccountPreferences,
  useIsAccountLive,
} from '@/features/settings/hooks/use-cookie-choices';
import { useSavedTimezone } from '@/features/settings/hooks/use-saved-timezone';
import { PREFERENCES_QUERY_KEY } from '@/features/settings/lib/language-preferences';

import { today } from './calendar-clock';
import type { IsoDate } from './calendar-dates';
import { middayOf, secondZoneDifference, zoneAt, type CalendarZone } from './calendar-timezones';

export type CalendarTimezones = {
  home: CalendarZone;
  /** The second zone saved with the account, if any. */
  second: CalendarZone | null;
  /** Whether Week and Day show the second zone's hours. */
  isShowingSecond: boolean;
  /** Saves the second zone to the account (null for none); false if it failed. */
  chooseSecond: (zone: string | null) => Promise<boolean>;
  /** How far the second zone is ahead of home on a day, in minutes. */
  differenceOn: (date: IsoDate) => number;
};

/**
 * The calendar's timezones: home is the zone of the saved region (as Settings › Location
 * shows it) and the second zone is saved with the account (`secondTimeZone` in
 * `/account/preferences`), so it follows the candidate to every device; none until chosen.
 */
export function useCalendarTimezones(): CalendarTimezones {
  const isSignedIn = useIsAccountLive();
  const preferences = useAccountPreferences(isSignedIn);
  const savedHome = useSavedTimezone();
  const chooseSecond = useChooseSecondZone();
  const savedSecond = preferences.data?.secondTimeZone ?? null;
  const day = today();

  return useMemo(() => {
    const at = middayOf(day);
    const second = savedSecond ? zoneAt(savedSecond, at) : null;
    return {
      home: zoneAt(savedHome, at),
      second,
      isShowingSecond: second !== null,
      chooseSecond,
      differenceOn: (date: IsoDate) =>
        savedSecond ? secondZoneDifference(savedHome, savedSecond, date) : 0,
    };
  }, [chooseSecond, savedHome, savedSecond, day]);
}

/** Saves the second zone at once on screen, and puts it back if the account can't keep it. */
function useChooseSecondZone(): (zone: string | null) => Promise<boolean> {
  const queryClient = useQueryClient();
  return useCallback(
    async (zone: string | null) => {
      const key = PREFERENCES_QUERY_KEY;
      const previous = queryClient.getQueryData<AccountPreferences>(key);
      // A load still on its way would overwrite the change.
      void queryClient.cancelQueries({ queryKey: key });
      if (previous) queryClient.setQueryData(key, { ...previous, secondTimeZone: zone });
      try {
        const saved = await (await accountApi()).updatePreferences({ secondTimeZone: zone });
        queryClient.setQueryData(key, saved);
        return true;
      } catch {
        if (previous) queryClient.setQueryData(key, previous);
        void queryClient.invalidateQueries({ queryKey: key });
        return false;
      }
    },
    [queryClient],
  );
}
