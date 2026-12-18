'use client';

import { useRouteSearchParams } from '@/hooks/use-route-search-params';

import { parseCalendarDate, parseCalendarPreview, parseCalendarView } from '../lib/sample-calendar';
import { CalendarPage } from './calendar-page';

/** `/calendar?view=&date=&preview=`, read in the browser so the page is static. */
export function CalendarRoute() {
  const { preview, view, date } = useRouteSearchParams();
  const state = parseCalendarPreview(preview);
  return (
    // Keyed so a navigation to another ?preview= starts afresh.
    <CalendarPage
      key={state}
      preview={state}
      initialView={parseCalendarView(view)}
      initialDate={parseCalendarDate(date)}
    />
  );
}
