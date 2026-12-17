'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Fragment, useEffect, useRef, type ReactNode } from 'react';

import { useSettingsStore } from '../lib/settings-store';

/**
 * Every time on screen follows the 12- or 24-hour choice. The saved choice is read once the
 * page has hydrated. A change redraws what is inside, and fetches data again so times worked
 * out when it arrived (message times, session timelines) follow it too.
 */
export function ClockFormatBoundary({ children }: Readonly<{ children: ReactNode }>) {
  const queryClient = useQueryClient();
  const timeFormat = useSettingsStore((state) => state.language.timeFormat);
  const shownFormat = useRef(timeFormat);

  useEffect(() => {
    useSettingsStore.getState().loadTimeFormat();
  }, []);

  useEffect(() => {
    if (shownFormat.current === timeFormat) return;
    shownFormat.current = timeFormat;
    void queryClient.invalidateQueries();
  }, [timeFormat, queryClient]);

  return <Fragment key={timeFormat}>{children}</Fragment>;
}
