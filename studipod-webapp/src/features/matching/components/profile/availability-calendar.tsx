'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import {
  WEEKDAY_KEYS,
  dateParts,
  monthWeeks,
  shiftMonth,
  yearMonthOf,
  type MonthNumber,
} from '@/features/onboarding/components/exam-days/exam-days-utils';
import { useExamDayFormat } from '@/features/onboarding/components/exam-days/use-exam-days-format';
import { cn } from '@/lib/utilities/cn';
import { inWeekOrder } from '@/lib/utilities/date-preferences';

type AvailabilityCalendarProps = {
  /** The days they can study (ISO), in your own time zone. */
  days: readonly string[];
  firstName: string;
};

const ARROW =
  'grid size-11 cursor-pointer place-items-center rounded-lg border border-line text-icon-strong transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none md:size-8';

/**
 * The days someone can study ("I'm available to study"): a read-only month starting on the
 * first day of the week chosen in Settings, with their days filled blue. Opens on the month
 * of their next study day; arrows move by month and the new month fades in.
 */
export function AvailabilityCalendar({ days, firstName }: AvailabilityCalendarProps) {
  const t = useTranslations('Partners.profile');
  const dayNames = useTranslations('Onboarding.ExamDays');
  const format = useExamDayFormat();
  const [view, setView] = useState(() =>
    yearMonthOf(days[0] ?? new Date().toISOString().slice(0, 10)),
  );
  const studyDays = new Set(days);
  const monthLabel = dayNames('monthYear', {
    month: dayNames(`monthsLong.${String(view.month + 1) as MonthNumber}`),
    year: view.year,
  });

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 md:p-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setView((current) => shiftMonth(current, -1))}
          aria-label={t('previousMonth')}
          className={ARROW}
        >
          <ShellIcon name="chev-left" size={16} />
        </button>
        <p aria-live="polite" className="text-body-md font-medium text-fg">
          {monthLabel}
        </p>
        <button
          type="button"
          onClick={() => setView((current) => shiftMonth(current, 1))}
          aria-label={t('nextMonth')}
          className={ARROW}
        >
          <ShellIcon name="chev-right" size={16} />
        </button>
      </div>

      <table key={`${view.year}-${view.month}`} className="w-full table-fixed animate-fade-in">
        <caption className="sr-only">{monthLabel}</caption>
        <thead>
          <tr>
            {inWeekOrder(WEEKDAY_KEYS).map((key) => (
              <th
                key={key}
                scope="col"
                abbr={dayNames(`weekdaysLong.${key}`)}
                className="pb-1 text-caption font-normal text-fg-tertiary"
              >
                {dayNames(`weekdays.${key}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthWeeks(view).map((week) => (
            <tr key={week.find(Boolean) ?? 'blank'}>
              {week.map((iso, index) => {
                if (!iso) return <td key={`blank-${index}`} />;
                const isStudyDay = studyDays.has(iso);
                return (
                  <td key={iso} className="py-0.5 text-center">
                    <span
                      aria-hidden={isStudyDay || undefined}
                      className={cn(
                        'mx-auto grid size-9 place-items-center rounded-full text-body-sm md:size-9 md:text-body-md',
                        isStudyDay
                          ? 'bg-action-primary font-medium text-on-brand shadow-elevation-sm'
                          : 'text-fg',
                      )}
                    >
                      {dateParts(iso).day}
                    </span>
                    {isStudyDay ? (
                      <span className="sr-only">
                        {t('availableDayLabel', { date: format.fullDate(iso), firstName })}
                      </span>
                    ) : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <p className="flex items-center gap-2 text-caption text-fg-secondary">
        <span aria-hidden className="size-2 rounded-full bg-action-primary" />
        {t('availableLegend', { firstName })}
      </p>
    </div>
  );
}
