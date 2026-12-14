'use client';

import { useTranslations } from 'next-intl';
import { useRef, type ReactNode } from 'react';

import type { ExamDay } from '../../api';
import { ExamDayCard } from './exam-day-card';
import { gmtOffset } from './exam-days-utils';

type ExamDaysListProps = {
  days: readonly ExamDay[];
  timeZone: string;
  onChange: (day: ExamDay) => void;
  onRemove: (date: string) => void;
  /** Heading in place of "Your study days" (Availability's week view: "Study days this week"). */
  title?: string;
  /** Extra controls under a day's times (Availability: "Repeat every week"). */
  renderDayFooter?: (day: ExamDay) => ReactNode;
};

/**
 * "Your exam days" (design 2.5): a count beside the heading, then one card per picked day
 * (sorted by date), or the "No exam days yet" box; the timezone footnote sits right under
 * them.
 */
export function ExamDaysList({
  days,
  timeZone,
  onChange,
  onRemove,
  title,
  renderDayFooter,
}: ExamDaysListProps) {
  const t = useTranslations('Onboarding.ExamDays');
  const headingRef = useRef<HTMLHeadingElement>(null);

  return (
    <section aria-labelledby="exam-days-list-title" className="flex min-w-0 flex-1 flex-col gap-3">
      <div className="flex h-5 items-center justify-between gap-3">
        <h2
          id="exam-days-list-title"
          ref={headingRef}
          tabIndex={-1}
          className="rounded-sm text-body-md font-medium text-fg focus-visible:shadow-focus focus-visible:outline-none"
        >
          {title ?? t('listTitle')}
        </h2>
        <span aria-live="polite" className="text-caption text-fg-tertiary">
          {t('count', { count: days.length })}
        </span>
      </div>

      {days.length === 0 ? (
        <div className="flex animate-fade-in flex-col gap-1.5 rounded-lg bg-subtle p-4">
          <p className="text-body-sm font-medium text-fg">{t('emptyTitle')}</p>
          <p className="text-body-sm text-fg-secondary">{t('emptyBody')}</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3 md:gap-2">
          {days.map((day) => (
            <ExamDayCard
              key={day.date}
              day={day}
              onChange={onChange}
              footer={renderDayFooter?.(day)}
              onRemove={() => {
                onRemove(day.date);
                // The card (and its button) is gone: keep focus in the list.
                headingRef.current?.focus();
              }}
            />
          ))}
        </ul>
      )}

      <p className="text-caption text-fg-tertiary">
        {t('footnote', { timezone: timeZone, offset: gmtOffset(timeZone) })}
      </p>
    </section>
  );
}
