'use client';

import { useTranslations } from 'next-intl';

import { ShellIcon } from '@/components/ui/icon';
import { dateParts } from '@/features/onboarding/components/exam-days/exam-days-utils';
import { useExamDayFormat } from '@/features/onboarding/components/exam-days/use-exam-days-format';
import { formatClock } from '@/lib/utilities/clock';

import type { WeeklyPattern } from '../lib/study-days';

type WeeklyPatternsProps = {
  patterns: readonly WeeklyPattern[];
  onRemove: (pattern: WeeklyPattern) => void;
};

/**
 * "Every week": each run of three or more days on the same weekday with the same times, as
 * one line ("Every Tuesday, evening 6:00 PM–9:00 PM · 12 days, Tue 15 Dec 2026 to Tue 2 Mar
 * 2027") with Remove, which takes every day of the run off the list. Hidden when there are
 * none. Worked out from the days themselves, so it updates as days are added or changed.
 */
export function WeeklyPatterns({ patterns, onRemove }: WeeklyPatternsProps) {
  const t = useTranslations('Availability');
  const tDays = useTranslations('Onboarding.ExamDays');
  const { cardDate } = useExamDayFormat();
  if (patterns.length === 0) return null;

  return (
    <section
      aria-labelledby="weekly-patterns-title"
      className="flex animate-fade-in flex-col gap-2 rounded-xl border border-line bg-surface p-3 md:p-4"
    >
      <h2 id="weekly-patterns-title" className="text-body-md font-medium text-fg">
        {t('Patterns.title')}
      </h2>
      <ul className="flex flex-col divide-y divide-line">
        {patterns.map((pattern) => {
          const weekday = tDays(`weekdaysLong.${dateParts(pattern.first).weekday}`);
          const first = cardDate(pattern.first);
          const last = cardDate(pattern.last);
          return (
            <li
              key={`${pattern.first}-${pattern.slot}`}
              className="flex animate-enter items-center gap-3 py-2.5 first:pt-0 last:pb-0"
            >
              <ShellIcon name="refresh" size={16} className="shrink-0 text-icon-brand" />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-body-sm font-medium text-fg">
                  {t('Patterns.row', {
                    weekday,
                    slot: tDays(`slotsLower.${pattern.slot}`),
                    start: formatClock(pattern.start),
                    end: formatClock(pattern.end),
                  })}
                </span>
                <span className="text-caption text-fg-tertiary">
                  {t('Patterns.meta', { count: pattern.dates.length, first, last })}
                </span>
              </div>
              <button
                type="button"
                aria-label={t('Patterns.removeLabel', { weekday, first, last })}
                onClick={() => onRemove(pattern)}
                className="shrink-0 cursor-pointer rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
              >
                {t('Patterns.remove')}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
