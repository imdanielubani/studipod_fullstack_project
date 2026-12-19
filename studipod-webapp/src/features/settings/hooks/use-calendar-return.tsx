'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef } from 'react';

import { notify } from '@/components/ui/toast';

import { parseCalendarReturn, withoutCalendarReturn } from '../lib/calendar-return';
import { accountKeys } from './use-account';

/**
 * Back from Google or Microsoft: a toast says how it went, the connections are read again,
 * and the query leaves the address so a reload doesn't repeat it.
 */
export function useCalendarReturn(): void {
  const t = useTranslations('Settings.Calendars');
  const tc = useTranslations('Settings.Common');
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const handled = useRef<string | null>(null);
  const search = params.toString();

  useEffect(() => {
    const result = parseCalendarReturn(params);
    if (!result || handled.current === search) return;
    handled.current = search;
    const calendar = t(result.provider);
    if (result.outcome === 'connected') {
      notify.success({
        id: 'calendar-return',
        title: t('Return.connectedTitle', { calendar }),
        description: t('Return.connectedBody'),
        dismissLabel: tc('dismiss'),
      });
    } else {
      notify.error({
        id: 'calendar-return',
        title: t('Return.problemTitle', { calendar }),
        description: t(`Return.${result.reason}`),
        dismissLabel: tc('dismiss'),
      });
    }
    void queryClient.invalidateQueries({ queryKey: accountKeys.calendars });
    router.replace(`${pathname}${withoutCalendarReturn(search)}` as typeof pathname, {
      scroll: false,
    });
  }, [params, search, pathname, router, queryClient, t, tc]);
}

function CalendarReturnListener(): null {
  useCalendarReturn();
  return null;
}

/**
 * Drop-in for pages the provider sends people back to (Settings › Connected accounts and
 * Calendar › Sync). Reading the address needs a Suspense boundary of its own.
 */
export function CalendarReturnToast() {
  return (
    <Suspense fallback={null}>
      <CalendarReturnListener />
    </Suspense>
  );
}
