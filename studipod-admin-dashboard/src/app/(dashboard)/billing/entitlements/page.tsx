import type { Metadata } from 'next';

import { EntitlementsPage } from '@/features/subscription-management/components/entitlements/entitlements-page';

export const metadata: Metadata = { title: 'Entitlements' };

export default function EntitlementsRoute() {
  return <EntitlementsPage />;
}
