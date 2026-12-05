import { chipKey } from '@/features/onboarding/components/subjects/chip-list';

export const DETAIL_TABS = ['overview', 'subjects'] as const;
export type DetailTab = (typeof DETAIL_TABS)[number];

export function parseDetailTab(value: string | string[] | undefined): DetailTab {
  return value === 'subjects' ? 'subjects' : 'overview';
}

/** Whether a subject is also one of the exam's weak areas (case and spacing ignored). */
export function isWeakArea(weakAreas: readonly string[], subject: string): boolean {
  const key = chipKey(subject);
  return weakAreas.some((area) => chipKey(area) === key);
}
