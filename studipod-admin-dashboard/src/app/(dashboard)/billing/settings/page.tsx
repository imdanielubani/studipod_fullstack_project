import type { Metadata } from 'next';

import { BillingSettingsPage } from '@/features/subscription-management/components/settings/billing-settings-page';

export const metadata: Metadata = { title: 'Billing settings' };

export default function BillingSettingsRoute() {
  return <BillingSettingsPage />;
}
