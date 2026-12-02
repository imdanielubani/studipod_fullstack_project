import type { Metadata } from 'next';

import { ProfessionsPage } from '@/features/examination-management/components/professions/professions-page';

export const metadata: Metadata = { title: 'Professions & levels' };

export default function ProfessionsAndLevelsPage() {
  return <ProfessionsPage />;
}
