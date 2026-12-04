'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { formatExamDate } from '@/features/dashboard/lib/format';
import { daysUntil } from '@/features/dashboard/lib/sample-home';
import { cn } from '@/lib/utilities/cn';

type ExamDatesProps = {
  date: string;
  now: Date;
  /** Extra facts in the same row (the detail header adds the session count). */
  children?: ReactNode;
  className?: string;
};

/** "📅 Exam day 15 Sep 2027 · 🕒 293 days to go" (phones drop "Exam day"). */
export function ExamDates({ date, now, children, className }: ExamDatesProps) {
  const t = useTranslations('Exams');
  const formatted = formatExamDate(date);
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-fg-secondary',
        className,
      )}
    >
      <ExamFact icon="calendar">
        <span className="hidden md:inline">{t('examDay', { date: formatted })}</span>
        <span className="md:hidden">{formatted}</span>
      </ExamFact>
      <ExamFact icon="clock">{t('daysToGo', { days: daysUntil(date, now) })}</ExamFact>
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
