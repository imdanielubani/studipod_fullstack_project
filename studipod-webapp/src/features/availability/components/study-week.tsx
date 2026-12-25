'use client';

import { useTranslations } from 'next-intl';

import { ShellIcon } from '@/components/ui/icon';
import type { ExamDay } from '@/features/onboarding/api';
import {
  addDays,
  dateParts,
  parseIsoDate,
} from '@/features/onboarding/components/exam-days/exam-days-utils';
import { useExamDayFormat } from '@/features/onboarding/components/exam-days/use-exam-days-format';
import { formatClock } from '@/lib/utilities/clock';
import { cn } from '@/lib/utilities/cn';

import { weekDates } from '../lib/study-days';
import { numericDay } from '@/lib/utilities/date-preferences';

type StudyWeekProps = {
  /** The first day of the week on screen (the week start chosen in Settings). */
  weekStart: string;
  today: string;
  days: readonly ExamDay[];
  onToggle: (date: string) => void;
  onWeekChange: (weekStart: string) => void;
};

/** "9:00\u00a0AM": a no-break space so a narrow day column wraps after the dash, never inside a time. */
const keepTogether = (hhmm: string) => formatClock(hhmm).replace(' ', '\u00a0');

const NAV_BUTTON =
  'grid size-8 cursor-pointer place-items-center rounded-md border border-line bg-surface text-fg transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40';

/**
 * Week view: the seven days from the chosen first day of the week, with each study day's
 * part of the day and times, so a weekly pattern shows at a glance. Seven columns from 768px, one row per day below that. Selecting
 * a day adds or removes it, as on the month calendar; past days can't be picked, and the
 * weeks before this one can't be opened.
 */
export function StudyWeek({ weekStart, today, days, onToggle, onWeekChange }: StudyWeekProps) {
  const t = useTranslations('Availability');
  const tDays = useTranslations('Onboarding.ExamDays');
  const { fullDate } = useExamDayFormat();
  const byDate = new Map(days.map((day) => [day.date, day]));
  const dates = weekDates(weekStart);
  const first = dateParts(dates[0]!);
  const last = dateParts(dates[6]!);
  const isThisWeek = weekStart <= today;

  const firstDay = { year: first.year, month: Number(first.month), day: first.day };
  const lastDay = { year: last.year, month: Number(last.month), day: last.day };
  const range = t('weekRange', {
    start:
      numericDay(firstDay, { withYear: first.year !== last.year }) ??
      tDays('dayMonth', { day: first.day, month: tDays(`months.${first.month}`) }),
    end:
      numericDay(lastDay) ??
      tDays('dayMonthYear', {
        day: last.day,
        month: tDays(`months.${last.month}`),
        year: last.year,
      }),
  });

  return (
    <section
      aria-label={range}
      className="flex w-full animate-fade-in flex-col gap-3 rounded-xl border border-line bg-surface p-3 md:p-4"
    >
      <div className="flex h-8 items-center justify-between gap-3">
        <button
          type="button"
          className={NAV_BUTTON}
          aria-label={t('previousWeek')}
          disabled={isThisWeek}
          onClick={() => onWeekChange(addDays(weekStart, -7))}
        >
          <ShellIcon name="chev-left" size={16} />
        </button>
        <p aria-live="polite" className="text-body-md font-medium text-fg">
          {range}
        </p>
        <button
          type="button"
          className={NAV_BUTTON}
          aria-label={t('nextWeek')}
          onClick={() => onWeekChange(addDays(weekStart, 7))}
        >
          <ShellIcon name="chev-right" size={16} />
        </button>
      </div>

      <ul className="flex flex-col gap-2 md:grid md:grid-cols-7">
        {dates.map((date) => {
          const day = byDate.get(date);
          const parts = dateParts(date);
          const isPast = date < today;
          const isToday = date === today;
          const time = day
            ? t('slotTime', {
                slot: tDays(`slotsLower.${day.slot}`),
                start: formatClock(day.start),
                end: formatClock(day.end),
              })
            : 'none';
          return (
            <li key={date} className="min-w-0">
              <button
                type="button"
                aria-pressed={Boolean(day)}
                aria-disabled={isPast || undefined}
                aria-label={t('weekDayLabel', {
                  date: fullDate(date),
                  isToday: String(isToday),
                  time,
                })}
                onClick={() => {
                  if (!isPast) onToggle(date);
                }}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg border p-2.5 text-left md:min-h-32 md:flex-col md:items-stretch md:gap-2',
                  'transition-[background-color,border-color,box-shadow] duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none',
                  isPast
                    ? 'cursor-not-allowed border-line text-fg-disabled'
                    : 'cursor-pointer border-line hover:border-line-strong hover:bg-subtle',
                  isToday && 'border-focus',
                )}
              >
                <span className="flex w-16 shrink-0 items-baseline gap-1.5 md:w-auto md:flex-col md:items-start md:gap-0">
                  <span className="text-caption text-fg-tertiary">
                    {tDays(`weekdaysShort.${parts.weekday}`)}
                  </span>
                  <span
                    className={cn(
                      'text-body-md font-semibold',
                      isPast ? 'text-fg-disabled' : 'text-fg',
                    )}
                  >
                    {parseIsoDate(date).getUTCDate()}
                  </span>
                </span>
                {day ? (
                  <span
                    key={`${day.slot}-${day.start}-${day.end}`}
                    className="flex min-w-0 flex-1 animate-enter flex-col rounded-md bg-action-primary px-2 py-1.5 text-on-brand"
                  >
                    <span className="text-caption font-medium">{tDays(`slots.${day.slot}`)}</span>
                    <span className="text-caption">
                      {t('range', { start: keepTogether(day.start), end: keepTogether(day.end) })}
                    </span>
                  </span>
                ) : isPast ? null : (
                  <span className="flex items-center gap-1 text-caption text-fg-tertiary md:mt-auto">
                    <ShellIcon name="plus" size={12} />
                    {t('add')}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
