'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { myExamsOptions } from '@/features/examinations/hooks/use-exams';
import { useSharedProgress } from '@/features/settings/hooks/use-own-profile';

import { calendarExamsOf, type CalendarExams } from './calendar-exams';

/**
 * The exam days on the calendar: the main exam in My exams and its days (the same list My
 * exams and onboarding's exam days show), with start times from the onboarding answers when
 * they are loaded; none while it loads, if it can't be read, or if no days are saved.
 */
export function useCalendarExams(): CalendarExams | null {
  const myExams = useQuery(myExamsOptions());
  const data = myExams.data;
  const times = useSharedProgress()?.answers['exam-days']?.days;
  return useMemo(() => (data ? calendarExamsOf(data, times) : null), [data, times]);
}
