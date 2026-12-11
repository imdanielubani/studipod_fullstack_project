'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import type { ExamDay } from '../api';
import { ExamCalendar } from '../components/exam-days/exam-calendar';
import { ExamDaysList } from '../components/exam-days/exam-days-list';
import {
  isTimeRangeValid,
  newExamDay,
  parseExamMonth,
  resolveTimeZone,
  normaliseDays,
  sortDays,
  todayIso,
  yearMonthOf,
} from '../components/exam-days/exam-days-utils';
import { SkipExamDaysDialog } from '../components/exam-days/skip-exam-days-dialog';
import { usePrimaryExamName } from '../components/exam-days/use-exam-days-format';
import type { StepProps } from '../components/onboarding-step-view';
import { StepFrame } from '../components/step-frame';
import { useExitDraft } from '../hooks/use-exit-draft';
import { useSaveStep } from '../hooks/use-onboarding';

/**
 * 07 Exam days: pick every day of the exam on the calendar, then a time for each. Saving
 * with no days is allowed; "Skip for now" asks first, because matching relies on the days.
 */
export function ExamDaysStep({ progress }: StepProps) {
  const t = useTranslations('Onboarding.ExamDays');
  const tCommon = useTranslations('Onboarding.Common');
  const { save, skip, goBack, isSaving, hasError } = useSaveStep('exam-days');
  const contentRef = useRef<HTMLDivElement>(null);

  const [today] = useState(() => todayIso());
  const [days, setDays] = useState<ExamDay[]>(() =>
    sortDays(normaliseDays(progress.answers['exam-days']?.days ?? [])),
  );
  const [isSkipOpen, setIsSkipOpen] = useState(false);
  const [initialMonth] = useState(
    () =>
      parseExamMonth(progress.answers.exam?.exams[0]?.month) ?? yearMonthOf(days[0]?.date ?? today),
  );

  const examName = usePrimaryExamName(progress) ?? t('examFallback');
  const timeZone = resolveTimeZone(progress.answers.location?.timezone);
  const selected = new Set(days.map((day) => day.date));

  const toggleDay = (date: string) => {
    setDays((current) =>
      current.some((day) => day.date === date)
        ? current.filter((day) => day.date !== date)
        : sortDays([...current, newExamDay(date)]),
    );
  };

  const updateDay = (next: ExamDay) => {
    setDays((current) => current.map((day) => (day.date === next.date ? next : day)));
  };

  useExitDraft('exam-days', () =>
    days.length > 0 && days.every((day) => isTimeRangeValid(day)) ? { days } : null,
  );

  const onContinue = () => {
    // Continue with no days is a skip in disguise: ask the same question Skip asks.
    if (days.length === 0) {
      setIsSkipOpen(true);
      return;
    }
    if (days.some((day) => !isTimeRangeValid(day))) {
      contentRef.current?.querySelector<HTMLSelectElement>('[data-invalid-end]')?.focus();
      return;
    }
    save({ days });
  };

  return (
    <StepFrame
      title={t('title')}
      subtitle={t('subtitle', { exam: examName })}
      primaryLabel={tCommon('continue')}
      onPrimary={onContinue}
      isSaving={isSaving}
      hasSaveError={hasError}
      onBack={goBack}
      onSkip={() => setIsSkipOpen(true)}
      skipLabel={t('skipForNow')}
    >
      <div ref={contentRef} className="flex flex-col gap-5 md:gap-6 lg:flex-row lg:items-start">
        <ExamCalendar
          selected={selected}
          onToggle={toggleDay}
          initialMonth={initialMonth}
          today={today}
        />
        <ExamDaysList days={days} timeZone={timeZone} onChange={updateDay} onRemove={toggleDay} />
        <SkipExamDaysDialog
          open={isSkipOpen}
          onCancel={() => setIsSkipOpen(false)}
          onConfirm={() => {
            setIsSkipOpen(false);
            skip();
          }}
        />
      </div>
    </StepFrame>
  );
}
