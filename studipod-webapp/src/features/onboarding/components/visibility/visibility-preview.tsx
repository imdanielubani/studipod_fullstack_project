'use client';

import { useTranslations } from 'next-intl';

import { formatClock } from '@/lib/utilities/clock';
import { useSessionStore } from '@/stores/session-store';

import type { ExamDay, OnboardingProgress } from '../../api';
import {
  dateParts,
  gmtOffset,
  parseExamMonth,
  usesPresetHours,
} from '../exam-days/exam-days-utils';
import { usePrimaryExamName, useExamDayFormat } from '../exam-days/use-exam-days-format';
import { PhotoCircle } from '../photo-circle';
import { usePreviewLabels } from './use-preview-labels';
import { numericDay } from '@/lib/utilities/date-preferences';

type VisibilityPreviewProps = {
  progress: OnboardingProgress;
  showProfession: boolean;
  showEducationLevel: boolean;
  showExamDate: boolean;
};

/**
 * "How others see you" (design 3.5): the candidate's card as partners will see it, built
 * from their answers. The switches hide the matching lines as they change, and each line
 * fades in when it comes back (or its text changes).
 */
export function VisibilityPreview({
  progress,
  showProfession,
  showEducationLevel,
  showExamDate,
}: VisibilityPreviewProps) {
  const t = useTranslations('Onboarding.Visibility.Preview');
  const candidate = useSessionStore((state) => state.session?.candidate ?? null);
  const labels = usePreviewLabels(progress);
  const examName = usePrimaryExamName(progress);
  const { shortDate } = useExamDayFormat();
  const formatRange = useExamRange();
  const tDays = useTranslations('Onboarding.ExamDays');

  const firstName = candidate?.firstName.trim() ?? '';
  const lastName = candidate?.lastName.trim() ?? '';
  // Partners see the full name, so the preview shows it too.
  const name = firstName ? [firstName, lastName].filter(Boolean).join(' ') : t('nameFallback');
  const initials = `${(firstName || name)[0] ?? ''}${lastName[0] ?? ''}`.toUpperCase();

  const identityLine = [
    showProfession ? labels.profession : null,
    showEducationLevel ? labels.educationLevel : null,
  ]
    .filter(Boolean)
    .join(t('separator'));

  const days = progress.answers['exam-days']?.days ?? [];
  const primary = progress.answers.exam?.exams[0];
  const examWhen = showExamDate ? formatRange(days, primary?.month ?? null) : null;
  const examValue = examName ? [examName, examWhen].filter(Boolean).join(t('separator')) : null;

  const { location } = progress.answers;
  const place =
    labels.region && labels.countryShortName
      ? t('place', { region: labels.region, country: labels.countryShortName })
      : (labels.region ?? labels.countryShortName);
  const locationValue = location
    ? [place, gmtOffset(location.timezone)].filter(Boolean).join(t('separator'))
    : null;

  const daysValue =
    showExamDate && days.length > 0
      ? days
          .map((day) =>
            t('dayWithTime', {
              date: shortDate(day.date),
              time: usesPresetHours(day) ? tDays(`slotsLower.${day.slot}`) : formatClock(day.start),
            }),
          )
          .join(t('separator'))
      : null;

  return (
    <aside
      aria-labelledby="visibility-preview-title"
      className="flex w-full flex-col gap-4 rounded-xl border border-line bg-canvas p-5 lg:w-[300px] lg:shrink-0"
    >
      <h2
        id="visibility-preview-title"
        className="text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase"
      >
        {t('title')}
      </h2>
      <div className="flex items-center gap-3">
        <PhotoCircle
          photoUrl={progress.photoUrl}
          className="grid size-12 shrink-0 place-items-center rounded-full bg-[#3b82f6] text-h4 font-semibold text-on-brand"
        >
          {initials}
        </PhotoCircle>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-h4 font-semibold text-fg">{name}</p>
          {identityLine ? (
            <p key={identityLine} className="animate-fade-in text-body-sm text-fg-secondary">
              {identityLine}
            </p>
          ) : null}
        </div>
      </div>
      <dl className="flex flex-col gap-4">
        {examValue ? (
          <PreviewField key={`exam-${examValue}`} label={t('exam')} value={examValue} />
        ) : null}
        {locationValue ? (
          <PreviewField
            key={`location-${locationValue}`}
            label={t('location')}
            value={locationValue}
          />
        ) : null}
        {daysValue ? (
          <PreviewField key={`days-${daysValue}`} label={t('examDays')} value={daysValue} />
        ) : null}
      </dl>
    </aside>
  );
}

function PreviewField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex animate-fade-in flex-col gap-0.5">
      <dt className="text-caption text-fg-tertiary">{label}</dt>
      <dd className="text-body-sm font-medium text-fg">{value}</dd>
    </div>
  );
}

/**
 * When the exam is: "15–16 Sep 2027" (first to last exam day), "15 Sep 2027" for one day,
 * the exam month ("Sep 2027") when no days are saved, or nothing. In the numeric date
 * formats "15/09 – 16/09/2027" or "2027-09-15 – 2027-09-16".
 */
function useExamRange() {
  const t = useTranslations('Onboarding.Visibility.Preview');
  const { monthShort } = useExamDayFormat();
  const tDays = useTranslations('Onboarding.ExamDays');

  return (days: readonly ExamDay[], month: string | null): string | null => {
    const first = days[0];
    const last = days[days.length - 1];
    if (!first || !last) {
      const parsed = parseExamMonth(month);
      return parsed
        ? tDays('monthYear', { month: monthShort(parsed.month), year: parsed.year })
        : null;
    }
    const a = dateParts(first.date);
    const b = dateParts(last.date);
    const full = (parts: typeof a) =>
      tDays('dayMonthYear', {
        day: parts.day,
        month: tDays(`months.${parts.month}`),
        year: parts.year,
      });
    const toParts = (parts: typeof a) => ({ ...parts, month: Number(parts.month) });
    const lastNumeric = numericDay(toParts(b));
    if (lastNumeric) {
      if (first.date === last.date) return lastNumeric;
      const start = numericDay(toParts(a), { withYear: a.year !== b.year }) ?? '';
      return t('rangeSpaced', { start, end: lastNumeric });
    }
    if (first.date === last.date) return full(b);
    if (a.year === b.year && a.month === b.month) {
      return t('range', { start: String(a.day), end: full(b) });
    }
    if (a.year === b.year) {
      return t('rangeSpaced', {
        start: tDays('dayMonth', { day: a.day, month: tDays(`months.${a.month}`) }),
        end: full(b),
      });
    }
    return t('rangeSpaced', { start: full(a), end: full(b) });
  };
}
