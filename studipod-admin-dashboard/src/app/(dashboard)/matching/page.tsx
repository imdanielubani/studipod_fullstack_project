import type { Metadata } from 'next';

import { MatchingConfigurationPage } from '@/features/matching-management/components/configuration/configuration-page';

export const metadata: Metadata = { title: 'Matching configuration' };

export default function MatchingConfigurationRoute() {
  return <MatchingConfigurationPage />;
}
