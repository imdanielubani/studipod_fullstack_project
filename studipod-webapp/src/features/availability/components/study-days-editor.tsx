'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';

import { Alert, AlertAction } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import type { ExamDay, OnboardingProgress } from '@/features/onboarding/api';
import { ExamCalendar } from '@/features/onboarding/components/exam-days/exam-calendar';
import { ExamDaysList } from '@/features/onboarding/components/exam-days/exam-days-list';
import {
  isTimeRangeValid,
  newExamDay,
  resolveTimeZone,
  sortDays,
  todayIso,
  yearMonthOf,
} from '@/features/onboarding/components/exam-days/exam-days-utils';
import {
  useExamDayFormat,
  usePrimaryExamName,
} from '@/features/onboarding/components/exam-days/use-exam-days-format';
import { settingsHref } from '@/features/settings/lib/sections';

import { useSaveStudyDays } from '../hooks/use-save-study-days';
import { isSameStudyDays, mainSlot, splitStudyDays, studyDaysToSave } from '../lib/study-days';

const SAVED_TOAST_ID = 'availability-saved';

type StudyDaysEditorProps = { progress: OnboardingProgress };

/**
 * The same calendar and "Your study days" list as onboarding, with the same rules: one time
 * per day, Morning, Afternoon or Evening, and an end after the start. Days before today drop
 * out of the list but stay saved as they were. Changes are kept on screen until Save changes;
 * Discard changes puts back what is saved.
 */
export function StudyDaysEditor({ progress }: StudyDaysEditorProps) {
  const t = useTranslations('Availability');
  const tAuth = useTranslations('Auth.Common');
  const { shortDate } = useExamDayFormat();
  const saveDays = useSaveStudyDays();
  const contentRef = useRef<HTMLDivElement>(null);

  const [today] = useState(() => todayIso());
  const saved = splitStudyDays(progress.answers['exam-days']?.days ?? [], today);
  const [days, setDays] = useState<ExamDay[]>(() => saved.upcoming);
  const [initialMonth] = useState(() => yearMonthOf(saved.upcoming[0]?.date ?? today));

  const examName = usePrimaryExamName(progress) ?? t('examFallback');
  const timeZone = resolveTimeZone(progress.answers.location?.timezone);
  const selected = new Set(days.map((day) => day.date));
  const isChanged = !isSameStudyDays(days, saved.upcoming);

  const toggleDay = (date: string) => {
    saveDays.reset();
    setDays((current) =>
      current.some((day) => day.date === date)
        ? current.filter((day) => day.date !== date)
        : sortDays([...current, newExamDay(date)]),
    );
  };

  const updateDay = (next: ExamDay) => {
    saveDays.reset();
    setDays((current) => current.map((day) => (day.date === next.date ? next : day)));
  };

  const save = () => {
    if (days.some((day) => !isTimeRangeValid(day))) {
      contentRef.current?.querySelector<HTMLSelectElement>('[data-invalid-end]')?.focus();
      return;
    }
    saveDays.mutate(studyDaysToSave(saved.past, days), {
      onSuccess: () =>
        notify.success({
          id: SAVED_TOAST_ID,
          title: t('savedTitle'),
          description: t('savedBody'),
          dismissLabel: tAuth('dismiss'),
        }),
    });
  };

  const discard = () => {
    saveDays.reset();
    setDays(saved.upcoming);
  };

  const next = days[0];
  const slot = mainSlot(days);
  const summary = [
    t('summary', { count: days.length }),
    slot ? t('mostly', { slot }) : null,
    next ? t('next', { date: shortDate(next.date), start: next.start, end: next.end }) : null,
  ]
    .filter(Boolean)
    .join(t('separator'));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <p className="text-body-sm text-fg-secondary md:text-body-md">
          {t('subtitle', { exam: examName })}
        </p>
        <p className="text-body-sm font-medium text-fg">{summary}</p>
      </div>

      <div ref={contentRef} className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <ExamCalendar
          selected={selected}
          onToggle={toggleDay}
          initialMonth={initialMonth}
          today={today}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <ExamDaysList days={days} timeZone={timeZone} onChange={updateDay} onRemove={toggleDay} />
          <Link
            href={settingsHref('location')}
            className="self-start rounded-sm text-caption font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {t('changeTimezone')}
          </Link>
        </div>
      </div>

      {saveDays.isError ? (
        <Alert
          tone="danger"
          title={t('saveErrorTitle')}
          isScrolledIntoView
          actions={
            <AlertAction icon="refresh" onClick={save}>
              {t('tryAgain')}
            </AlertAction>
          }
        >
          {t('saveErrorBody')}
        </Alert>
      ) : null}

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-end">
        {isChanged ? (
          <p className="animate-fade-in text-body-sm text-fg-secondary md:mr-auto">
            {t('unsaved')}
          </p>
        ) : null}
        {isChanged ? (
          <Button variant="secondary" onClick={discard} disabled={saveDays.isPending}>
            {t('discard')}
          </Button>
        ) : null}
        <Button
          onClick={save}
          disabled={!isChanged}
          isLoading={saveDays.isPending}
          loadingLabel={t('saving')}
        >
          {t('save')}
        </Button>
      </div>
    </div>
  );
}
