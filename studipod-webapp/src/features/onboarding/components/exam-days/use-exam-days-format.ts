'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { numericDay } from '@/lib/utilities/date-preferences';

import { loadOnboardingApi, type OnboardingProgress } from '../../api';
import { onboardingKeys } from '../../hooks/use-onboarding';
import { dateParts, type MonthNumber } from './exam-days-utils';

/**
 * Message-based day formats, so month names match the design ("Sep", not "Sept"). Days
 * follow the date format chosen in Settings ("15/09/2027", "2027-09-15"); months don't.
 */
export function useExamDayFormat() {
  const t = useTranslations('Onboarding.ExamDays');

  /** "Wed 15 Sep 2027" */
  const cardDate = useCallback(
    (iso: string) => {
      const parts = dateParts(iso);
      const numeric = numericDay(numericParts(parts));
      if (numeric) return numeric;
      return t('cardDate', {
        weekday: t(`weekdaysShort.${parts.weekday}`),
        day: parts.day,
        month: t(`months.${parts.month}`),
        year: parts.year,
      });
    },
    [t],
  );

  /** "Wed 15 Sep" */
  const shortDate = useCallback(
    (iso: string) => {
      const parts = dateParts(iso);
      const numeric = numericDay(numericParts(parts), { withYear: false });
      if (numeric) return numeric;
      return t('shortDate', {
        weekday: t(`weekdaysShort.${parts.weekday}`),
        day: parts.day,
        month: t(`months.${parts.month}`),
      });
    },
    [t],
  );

  /** "Wednesday 15 September 2027", for screen readers. */
  const fullDate = useCallback(
    (iso: string) => {
      const parts = dateParts(iso);
      const numeric = numericDay(numericParts(parts));
      if (numeric) return numeric;
      return t('fullDate', {
        weekday: t(`weekdaysLong.${parts.weekday}`),
        day: parts.day,
        month: t(`monthsLong.${parts.month}`),
        year: parts.year,
      });
    },
    [t],
  );

  /** "September 2027" for a 0-based month. */
  const monthTitle = useCallback(
    (monthIndex: number, year: number) =>
      t('monthYear', { month: t(`monthsLong.${String(monthIndex + 1) as MonthNumber}`), year }),
    [t],
  );

  /** "Sep" for a 0-based month. */
  const monthShort = useCallback(
    (monthIndex: number) => t(`months.${String(monthIndex + 1) as MonthNumber}`),
    [t],
  );

  return { cardDate, shortDate, fullDate, monthTitle, monthShort };
}

function numericParts(parts: ReturnType<typeof dateParts>) {
  return { year: parts.year, month: Number(parts.month), day: parts.day };
}

/**
 * Name of the candidate's primary exam ("Final FRCA"), looked up in the catalogue for the
 * countries chosen on Where you are. `null` while loading or when no exam is saved.
 */
export function usePrimaryExamName(progress: OnboardingProgress): string | null {
  const countries = progress.answers.location?.countries ?? [];
  const examId = progress.answers.exam?.exams[0]?.examId ?? null;
  const exams = useQuery({
    queryKey: onboardingKeys.catalogue('exams', [...countries]),
    queryFn: async () => (await loadOnboardingApi()).listExams(countries),
    enabled: Boolean(examId) && countries.length > 0,
    staleTime: Number.POSITIVE_INFINITY,
  });
  if (!examId) return null;
  return exams.data?.find((exam) => exam.id === examId)?.name ?? null;
}
