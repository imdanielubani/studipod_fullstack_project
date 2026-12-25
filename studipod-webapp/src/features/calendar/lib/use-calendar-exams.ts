'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { myExamsOptions } from '@/features/examinations/hooks/use-exams';
import { sessionsSource } from '@/features/sessions/api';
import { useSharedProgress } from '@/features/settings/hooks/use-own-profile';

import { calendarExamsOf, SAMPLE_EXAMS, type CalendarExams } from './calendar-exams';

/**
 * The exam days on the calendar. With the API: the main exam in My exams and its days (the
 * same list My exams and onboarding's exam days show), with start times from the onboarding
 * answers when they are loaded; none while it loads, if it can't be read, or if no days are
 * saved. The built-in sample keeps its Final FRCA days.
 */
export function useCalendarExams(): CalendarExams | null {
  const isSample = sessionsSource() === 'sample';
  const myExams = useQuery({ ...myExamsOptions(), enabled: !isSample });
  const data = myExams.data;
  const times = useSharedProgress()?.answers['exam-days']?.days;
  return useMemo(() => {
    if (isSample) return SAMPLE_EXAMS;
    return data ? calendarExamsOf(data, times) : null;
  }, [isSample, data, times]);
}
