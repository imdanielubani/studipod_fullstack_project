import type { Metadata } from 'next';

import { LegalListPage } from '@/features/legal-management/components/legal-list-page';

export const metadata: Metadata = { title: 'Legal documents' };

export default function LegalDocumentsRoute() {
  return <LegalListPage />;
}
