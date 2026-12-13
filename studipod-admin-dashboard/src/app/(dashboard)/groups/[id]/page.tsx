import type { Metadata } from 'next';

import { GroupDetailPage } from '@/features/group-management/components/detail/group-detail-page';

export const metadata: Metadata = { title: 'Study group' };

export default async function StudyGroupRoute({ params }: PageProps<'/groups/[id]'>) {
  const { id } = await params;
  return <GroupDetailPage id={id} />;
}
