import type { Route } from 'next';

import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';

import type { DetailTab, ExamId } from './sample-exams';

/** `/my-exams/final-frca`, or its Subjects & topics tab. */
export function examHref(id: ExamId, tab: DetailTab = 'overview'): Route {
  const path = `${SHELL_ROUTES.myExams}/${id}`;
  return (tab === 'subjects' ? `${path}?tab=subjects` : path) as Route;
}
