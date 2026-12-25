import type { Metadata } from 'next';

import { PlanEditorPage } from '@/features/subscription-management/components/plans/plan-editor-page';

export const metadata: Metadata = { title: 'New plan' };

export default function NewPlanRoute() {
  return <PlanEditorPage />;
}
