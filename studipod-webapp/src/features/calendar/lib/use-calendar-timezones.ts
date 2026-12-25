'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { sessionsSource } from '@/features/sessions/api';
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
import { useCalendarStore } from './calendar-store';
import {
  middayOf,
  SAMPLE_DIFFERENCE_MINUTES,
  SAMPLE_HOME_ZONE,
  SAMPLE_SECOND_ZONE,
  secondZoneDifference,
  zoneAt,
  type CalendarZone,
} from './calendar-timezones';

export type CalendarTimezones = {
  /** False for the built-in sample, whose second zone is a switch kept for this visit. */
  isLive: boolean;
  home: CalendarZone;
  /** The second zone: the saved one with the API, New York in the sample. */
  second: CalendarZone | null;
  /** Whether Week and Day show the second zone's hours. */
  isShowingSecond: boolean;
  /** Sample only: shows or hides New York. */
  setShowSecond: (isOn: boolean) => void;
  /** With the API: saves the second zone to the account (null for none); false if it failed. */
  chooseSecond: (zone: string | null) => Promise<boolean>;
  /** How far the second zone is ahead of home on a day, in minutes. */
  differenceOn: (date: IsoDate) => number;
};

/**
 * The calendar's timezones. With the API, home is the zone of the saved region (as Settings ›
 * Location shows it) and the second zone is saved with the account (`secondTimeZone` in
 * `/account/preferences`), so it follows the candidate to every device; none until chosen.
 * The built-in sample keeps Europe/London and its New York switch.
 */
export function useCalendarTimezones(): CalendarTimezones {
  const isLive = sessionsSource() !== 'sample';
  const isAccountLive = useIsAccountLive();
  const preferences = useAccountPreferences(isLive && isAccountLive);
  const savedHome = useSavedTimezone();
  const isSampleOn = useCalendarStore((state) => state.showSecondTimezone);
  const setShowSecond = useCalendarStore((state) => state.setShowSecondTimezone);
  const chooseSecond = useChooseSecondZone();
  const savedSecond = isLive ? (preferences.data?.secondTimeZone ?? null) : null;
  const day = today();

  return useMemo(() => {
    if (!isLive) {
      return {
        isLive,
        home: SAMPLE_HOME_ZONE,
        second: SAMPLE_SECOND_ZONE,
        isShowingSecond: isSampleOn,
        setShowSecond,
        chooseSecond,
        differenceOn: () => SAMPLE_DIFFERENCE_MINUTES,
      };
    }
    const at = middayOf(day);
    const second = savedSecond ? zoneAt(savedSecond, at) : null;
    return {
      isLive,
      home: zoneAt(savedHome, at),
      second,
      isShowingSecond: second !== null,
      setShowSecond,
      chooseSecond,
      differenceOn: (date: IsoDate) =>
        savedSecond ? secondZoneDifference(savedHome, savedSecond, date) : 0,
    };
  }, [isLive, isSampleOn, setShowSecond, chooseSecond, savedHome, savedSecond, day]);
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
