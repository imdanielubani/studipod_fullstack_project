import type { Metadata } from 'next';

import { ResourceDetailPage } from '@/features/resource-management/components/detail/resource-detail-page';

export const metadata: Metadata = { title: 'Resource' };

export default async function ResourceRoute({ params }: PageProps<'/resources/[id]'>) {
  const { id } = await params;
  return <ResourceDetailPage id={id} />;
}
