import type { Metadata } from 'next';

import { PlansPage } from '@/features/subscription-management/components/plans/plans-page';

export const metadata: Metadata = { title: 'Plans & pricing' };

export default function PlansRoute() {
  return <PlansPage />;
}
