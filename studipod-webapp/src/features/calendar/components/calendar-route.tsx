'use client';

import { useRouteSearchParams } from '@/hooks/use-route-search-params';

import { parseCalendarDate, parseCalendarView } from '../lib/calendar-config';
import { CalendarPage } from './calendar-page';

/** `/calendar?view=&date=`, read in the browser so the page is static. */
export function CalendarRoute() {
  const { view, date } = useRouteSearchParams();
  return (
    <CalendarPage initialView={parseCalendarView(view)} initialDate={parseCalendarDate(date)} />
  );
}
