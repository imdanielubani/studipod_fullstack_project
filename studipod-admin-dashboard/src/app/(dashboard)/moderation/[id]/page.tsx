import type { Metadata } from 'next';

import { CasePage } from '@/features/moderation-management/components/case/case-page';

export const metadata: Metadata = { title: 'Report' };

export default async function ModerationCaseRoute({ params }: PageProps<'/moderation/[id]'>) {
  const { id } = await params;
  return <CasePage id={id} />;
}
