import type { Route } from 'next';

import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';

import type { DetailTab } from './exam-detail-tabs';

/** `/my-exams/gb-final-frca`, or its Subjects & topics tab. */
export function examHref(id: string, tab: DetailTab = 'overview'): Route {
  const path = `${SHELL_ROUTES.myExams}/${encodeURIComponent(id)}`;
  return (tab === 'subjects' ? `${path}?tab=subjects` : path) as Route;
}
