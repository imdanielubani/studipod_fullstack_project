import type { Metadata } from 'next';

import { ResourcesPage } from '@/features/resource-management/components/list/resources-page';

export const metadata: Metadata = { title: 'Reported resources' };

export default function ReportedResourcesPage() {
  return <ResourcesPage variant="reported" />;
}
