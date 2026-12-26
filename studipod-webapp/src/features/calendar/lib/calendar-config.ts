import type { Route } from 'next';

import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';

import { isIsoDate, type IsoDate } from './calendar-dates';

/**
 * Calendar routes, views and address parsing. Sessions come from the shared Sessions store
 * (see `calendar-events.ts`); Google Calendar sync is in `use-google-sync.ts`.
 */

export const CALENDAR_ROUTES = {
  calendar: SHELL_ROUTES.calendar,
  sync: `${SHELL_ROUTES.calendar}/sync` as Route,
  myExams: SHELL_ROUTES.myExams,
  partners: SHELL_ROUTES.partners,
  newSession: `${SHELL_ROUTES.sessions}/new` as Route,
  sessionsHistory: `${SHELL_ROUTES.sessions}?tab=history` as Route,
  session: (id: string) => `${SHELL_ROUTES.sessions}/${id}` as Route,
} as const;

export const CALENDAR_VIEWS = ['day', 'week', 'month'] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];
export const DEFAULT_VIEW: CalendarView = 'week';

export type ExamDay = {
  id: string;
  date: IsoDate;
  /** "Morning", or a start time ("13:30"); null when none is saved. */
  time: string | null;
  number: number;
};

/** The view in the address, or null to use the screen's default. */
export function parseCalendarView(value: string | string[] | undefined): CalendarView | null {
  const view = Array.isArray(value) ? value[0] : value;
  return CALENDAR_VIEWS.find((entry) => entry === view) ?? null;
}

/** A date from the address, kept to 2020 to 2035 so a typo can't send the view to year 9999. */
export function parseCalendarDate(value: string | string[] | undefined): IsoDate | null {
  const date = Array.isArray(value) ? value[0] : value;
  if (!date || !isIsoDate(date)) return null;
  const year = Number(date.slice(0, 4));
  return year >= 2020 && year <= 2035 ? date : null;
}
