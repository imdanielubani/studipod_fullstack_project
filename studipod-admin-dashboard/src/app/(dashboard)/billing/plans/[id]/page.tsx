import type { Metadata } from 'next';

import { PlanEditorPage } from '@/features/subscription-management/components/plans/plan-editor-page';

export const metadata: Metadata = { title: 'Plan' };

export default async function PlanRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PlanEditorPage id={id} />;
}
