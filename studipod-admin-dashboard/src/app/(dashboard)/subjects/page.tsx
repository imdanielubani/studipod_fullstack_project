import type { Metadata } from 'next';

import { TaxonomyPage } from '@/features/examination-management/components/taxonomy/taxonomy-page';

export const metadata: Metadata = { title: 'Taxonomy' };

export default function SubjectsPage() {
  return <TaxonomyPage />;
}
