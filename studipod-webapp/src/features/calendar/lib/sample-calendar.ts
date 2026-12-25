import type { Route } from 'next';

import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';

import { fromSample, today } from './calendar-clock';
import { isIsoDate, type IsoDate } from './calendar-dates';

/**
 * Calendar sample data and settings. Nothing here talks to Google or the backend (Google
 * Calendar sync is in `use-google-sync.ts`).
 * Sessions themselves come from the Sessions sample (see `calendar-events.ts`), so a change
 * made in one place shows in the other.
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

/** Design states to look at: `/calendar?preview=loading`. */
export const CALENDAR_PREVIEWS = [
  'default',
  'loading',
  'error',
  'empty',
  'connected',
  'sync-stopped',
] as const;
export type CalendarPreview = (typeof CALENDAR_PREVIEWS)[number];

/** The design's empty week: 14 to 20 December 2026. */
export const EMPTY_WEEK_DATE: IsoDate = '2026-12-14';

export const SAMPLE_ERROR_REFERENCE = '3CL9-18';

export const HOME_TIMEZONE = { name: 'Europe/London', offset: 'GMT+0' } as const;

/** The optional second timezone shown beside your own. */
export const SECOND_TIMEZONE = {
  city: 'New York',
  short: 'NY',
  offset: 'GMT−5',
  offsetHours: -5,
} as const;

export type ExamDay = {
  id: string;
  date: IsoDate;
  /** "Morning", or a start time ("13:30"); null when none is saved. */
  time: string | null;
  number: number;
};

/** Exam days from onboarding: Final FRCA, September 2027. */
export const EXAM_NAME = 'Final FRCA';
export const EXAM_DAYS: readonly ExamDay[] = [
  { id: 'exam-day-1', date: '2027-09-15', time: 'Morning', number: 1 },
  { id: 'exam-day-2', date: '2027-09-16', time: '13:30', number: 2 },
];

/** The view in the address, or null to use the screen's default. */
export function parseCalendarView(value: string | string[] | undefined): CalendarView | null {
  const view = Array.isArray(value) ? value[0] : value;
  return CALENDAR_VIEWS.find((entry) => entry === view) ?? null;
}

export function parseCalendarPreview(value: string | string[] | undefined): CalendarPreview {
  const preview = Array.isArray(value) ? value[0] : value;
  return CALENDAR_PREVIEWS.find((entry) => entry === preview) ?? 'default';
}

/** A date from the address, kept to 2020 to 2035 so a typo can't send the view to year 9999. */
export function parseCalendarDate(value: string | string[] | undefined): IsoDate | null {
  const date = Array.isArray(value) ? value[0] : value;
  if (!date || !isIsoDate(date)) return null;
  const year = Number(date.slice(0, 4));
  return year >= 2020 && year <= 2035 ? date : null;
}

/** Where the page opens: the date asked for, the empty preview's week, or today. */
export function initialDateFor(preview: CalendarPreview, date: IsoDate | null): IsoDate {
  if (date) return date;
  return preview === 'empty' ? fromSample(EMPTY_WEEK_DATE) : today();
}
