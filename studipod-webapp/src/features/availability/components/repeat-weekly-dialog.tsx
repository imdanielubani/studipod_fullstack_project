'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { RadioCard } from '@/components/ui/radio-card';
import type { ExamDay } from '@/features/onboarding/api';
import { addDays, dateParts } from '@/features/onboarding/components/exam-days/exam-days-utils';
import { useExamDayFormat } from '@/features/onboarding/components/exam-days/use-exam-days-format';
import { formatClock } from '@/lib/utilities/clock';

import { REPEAT_WEEKS, repeatUntil, weeklyCopies, type RepeatChoice } from '../lib/study-days';

type RepeatWeeklyDialogProps = {
  open: boolean;
  /** The day to repeat. Kept after closing so the content stays while the popup leaves. */
  day: ExamDay | null;
  /** Every day on screen, so days that already have a time are skipped. */
  days: readonly ExamDay[];
  /** Last day of the candidate's exam month, when it is known. */
  examEnd: string | null;
  onCancel: () => void;
  onConfirm: (copies: ExamDay[]) => void;
};

/**
 * "Repeat every Tuesday": copies a day's part of the day and times to the same weekday for
 * 4, 8 or 12 weeks (counting this one), or until the exam month ends. Shows how many days
 * it adds; days that already have a study time keep theirs. Nothing is saved until Save
 * changes on the page.
 */
export function RepeatWeeklyDialog({
  open,
  day,
  days,
  examEnd,
  onCancel,
  onConfirm,
}: RepeatWeeklyDialogProps) {
  return (
    <Dialog
      open={open && day !== null}
      labelledBy="repeat-weekly-title"
      describedBy="repeat-weekly-body"
      onDismiss={onCancel}
      className="md:w-[460px]"
    >
      {day ? (
        <RepeatChoices
          key={day.date}
          day={day}
          days={days}
          examEnd={examEnd}
          onCancel={onCancel}
          onConfirm={onConfirm}
        />
      ) : null}
    </Dialog>
  );
}

function RepeatChoices({
  day,
  days,
  examEnd,
  onCancel,
  onConfirm,
}: Omit<RepeatWeeklyDialogProps, 'day' | 'open'> & { day: ExamDay }) {
  const t = useTranslations('Availability.Repeat');
  const tDays = useTranslations('Onboarding.ExamDays');
  const { cardDate } = useExamDayFormat();
  const name = useId();
  const weekday = tDays(`weekdaysLong.${dateParts(day.date).weekday}`);
  // The exam choice only when the exam month ends at least a week after this day.
  const examChoice = examEnd && examEnd >= addDays(day.date, 7) ? examEnd : null;
  const [choice, setChoice] = useState<RepeatChoice>(examChoice ? 'exam' : '8');

  const until = repeatUntil(day.date, choice, examChoice);
  const copies = weeklyCopies(day, until, days);
  const options = [
    ...REPEAT_WEEKS.map((count) => ({
      value: String(count) as RepeatChoice,
      title: t('weeks', {
        count,
        date: cardDate(repeatUntil(day.date, String(count) as RepeatChoice, null)),
      }),
    })),
    ...(examChoice
      ? [{ value: 'exam' as const, title: t('exam', { date: cardDate(examChoice) }) }]
      : []),
  ];

  return (
    <>
      <div className="flex flex-col gap-2">
        <h2 id="repeat-weekly-title" className="text-h3 font-semibold text-fg">
          {t('title', { weekday })}
        </h2>
        <p id="repeat-weekly-body" className="text-body-md text-fg-secondary">
          {t('body', {
            slot: tDays(`slots.${day.slot}`),
            start: formatClock(day.start),
            end: formatClock(day.end),
            weekday,
            date: cardDate(day.date),
          })}
        </p>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-body-sm font-medium text-fg">{t('howLong')}</legend>
        {options.map((option) => (
          <RadioCard
            key={option.value}
            name={name}
            value={option.value}
            checked={choice === option.value}
            onChange={(value) => setChoice(value as RepeatChoice)}
            title={option.title}
            size="sm"
            radioSide="start"
          />
        ))}
      </fieldset>
      <p aria-live="polite" className="text-body-sm text-fg-secondary">
        {t('adds', { count: copies.length })}
      </p>
      <DialogActions>
        <Button variant="secondary" onClick={onCancel}>
          {t('cancel')}
        </Button>
        <Button disabled={copies.length === 0} onClick={() => onConfirm(copies)}>
          {t('confirm')}
        </Button>
      </DialogActions>
    </>
  );
}
