import { today } from './calendar-clock';
import {
  addDays,
  addMonths,
  isSameMonth,
  longDateWithYear,
  monthLabel,
  shortDateWithYear,
  weekRangeLabel,
  type IsoDate,
} from './calendar-dates';
import type { CalendarView } from './sample-calendar';

/** Where the arrows go: a day, a week or a month at a time (today, in today's month). */
export function stepDate(view: CalendarView, date: IsoDate, direction: 1 | -1): IsoDate {
  if (view === 'day') return addDays(date, direction);
  if (view === 'week') return addDays(date, direction * 7);
  const next = addMonths(date, direction);
  return isSameMonth(next, today()) ? today() : next;
}

/** The header's label: long on wide screens, short on tablets and phones. */
export function rangeLabels(view: CalendarView, date: IsoDate): { long: string; short: string } {
  if (view === 'day') return { long: longDateWithYear(date), short: shortDateWithYear(date) };
  if (view === 'week') return { long: weekRangeLabel(date), short: weekRangeLabel(date, true) };
  return { long: monthLabel(date), short: monthLabel(date) };
}
