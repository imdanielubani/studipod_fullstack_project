import type { Metadata } from 'next';

import { ResourcesPage } from '@/features/resource-management/components/list/resources-page';

export const metadata: Metadata = { title: 'Resource library' };

export default function ResourceLibraryPage() {
  return <ResourcesPage />;
}
