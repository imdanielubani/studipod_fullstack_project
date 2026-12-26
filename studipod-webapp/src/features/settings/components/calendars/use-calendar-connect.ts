'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { isApiError } from '@/lib/api/api-error';

import {
  ACCOUNT_ERROR_CODES as CODES,
  type CalendarProvider,
  type CalendarReturnTo,
} from '../../api/account';
import { useConnectCalendar } from '../../hooks/use-account';
import { useSettingsToast } from '../settings-ui';

/**
 * Connect (or reconnect) Google Calendar. The browser leaves for Google, so the button stays
 * busy until the page goes; a connection made without leaving the page shows at once.
 */
export function useCalendarConnect(
  returnTo: CalendarReturnTo,
  {
    navigate,
    onConnected,
  }: {
    /** Tests: where the browser would go. */
    navigate?: (url: string) => void;
    /** It connected without leaving the page. */
    onConnected?: () => void;
  } = {},
): {
  start: (provider: CalendarProvider) => void;
  /** The calendar being connected, while the button should show it is busy. */
  busy: CalendarProvider | null;
  problem: string | null;
} {
  const t = useTranslations('Settings.Calendars');
  const toast = useSettingsToast();
  const connect = useConnectCalendar(navigate);
  const [busy, setBusy] = useState<CalendarProvider | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const start = (provider: CalendarProvider) => {
    const calendar = t(provider);
    setProblem(null);
    setBusy(provider);
    connect.mutate(
      { provider, returnTo },
      {
        onSuccess: (started) => {
          if (started.kind === 'redirect') return;
          setBusy(null);
          onConnected?.();
          toast(
            'calendar-connected',
            t('Return.connectedTitle', { calendar }),
            t('Return.connectedBody'),
          );
        },
        onError: (error) => {
          setBusy(null);
          const code = isApiError(error) ? error.code : null;
          setProblem(
            code === CODES.calendarUnavailable
              ? t('unavailableProblem', { calendar })
              : code === CODES.calendarAlreadyConnected
                ? t('alreadyConnected', { calendar })
                : t('connectFailed', { calendar }),
          );
        },
      },
    );
  };

  return { start, busy, problem };
}
