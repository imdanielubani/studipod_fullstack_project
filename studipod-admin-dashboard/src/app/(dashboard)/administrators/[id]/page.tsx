import type { Metadata } from 'next';

import { AdministratorDetailPage } from '@/features/administrator-management/components/detail/administrator-detail-page';

export const metadata: Metadata = { title: 'Administrator' };

export default async function AdministratorRoute({ params }: PageProps<'/administrators/[id]'>) {
  const { id } = await params;
  return <AdministratorDetailPage id={id} />;
}
