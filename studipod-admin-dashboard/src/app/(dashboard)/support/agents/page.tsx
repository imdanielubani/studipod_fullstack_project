import type { Metadata } from 'next';

import { AgentsPage } from '@/features/support-management/components/agents/agents-page';

export const metadata: Metadata = { title: 'Support agents' };

export default function SupportAgentsRoute() {
  return <AgentsPage />;
}
