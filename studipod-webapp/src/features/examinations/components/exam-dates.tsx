'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { formatExamDate } from '@/features/dashboard/lib/format';
import { daysUntil } from '@/features/dashboard/lib/sample-home';
import { formatMonth } from '@/features/onboarding/components/exam/exam-format';
import { cn } from '@/lib/utilities/cn';

import type { MyExam } from '../api';
import { examSchedule } from '../lib/exam-schedule';

type ExamDatesProps = {
  exam: Pick<MyExam, 'examDays' | 'examMonth'>;
  now: Date;
  /** Extra facts in the same row (the detail header adds the session count). */
  children?: ReactNode;
  className?: string;
};

/** "15 Sep 2027", "September 2027" or the fallback, for the exam's schedule. */
export function useScheduleLabel() {
  const locale = useLocale();
  return (exam: Pick<MyExam, 'examDays' | 'examMonth'>, now: Date, none: string): string => {
    const schedule = examSchedule(exam, now);
    if (schedule.kind === 'day') return formatExamDate(schedule.date);
    if (schedule.kind === 'month') return formatMonth(schedule.month, locale, 'long');
    return none;
  };
}

/**
 * "📅 Exam day 15 Sep 2027 · 🕒 293 days to go" (phones drop "Exam day"). With only a month:
 * "📅 Sitting in September 2027"; with neither: "📅 Exam date not set".
 */
export function ExamDates({ exam, now, children, className }: ExamDatesProps) {
  const t = useTranslations('Exams');
  const locale = useLocale();
  const schedule = examSchedule(exam, now);

  const facts = (() => {
    if (schedule.kind === 'day') {
      const formatted = formatExamDate(schedule.date);
      return (
        <>
          <ExamFact icon="calendar">
            <span className="hidden md:inline">{t('examDay', { date: formatted })}</span>
            <span className="md:hidden">{formatted}</span>
          </ExamFact>
          <ExamFact icon="clock">{t('daysToGo', { days: daysUntil(schedule.date, now) })}</ExamFact>
        </>
      );
    }
    if (schedule.kind === 'month') {
      return (
        <ExamFact icon="calendar">
          {t('examMonth', { month: formatMonth(schedule.month, locale, 'long') })}
        </ExamFact>
      );
    }
    return <ExamFact icon="calendar">{t('noExamDate')}</ExamFact>;
  })();

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-fg-secondary',
        className,
      )}
    >
      {facts}
      {children}
    </div>
  );
}

export function ExamFact({
  icon,
  children,
}: {
  icon: 'calendar' | 'clock' | 'video';
  children: ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <ShellIcon name={icon} size={14} className="text-icon" />
      {children}
    </span>
  );
}
