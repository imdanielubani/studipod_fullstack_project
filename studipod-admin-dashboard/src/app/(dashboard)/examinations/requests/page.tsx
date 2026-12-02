import type { Metadata } from 'next';

import { RequestsPage } from '@/features/examination-management/components/requests/requests-page';

export const metadata: Metadata = { title: 'Requests' };

export default function CatalogueRequestsPage() {
  return <RequestsPage />;
}
