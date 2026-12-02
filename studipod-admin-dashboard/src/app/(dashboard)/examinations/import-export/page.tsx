import type { Metadata } from 'next';

import { ImportExportPage } from '@/features/examination-management/components/import-export/import-export-page';

export const metadata: Metadata = { title: 'Import & export' };

export default function CatalogueImportExportPage() {
  return <ImportExportPage />;
}
