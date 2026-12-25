import type { Metadata } from 'next';

import { HelpCentrePage } from '@/features/help-centre-management/components/help-centre-page';

export const metadata: Metadata = { title: 'Help centre' };

// Its own route, so /support/[id] doesn't treat "help-centre" as a ticket id.
export default function HelpCentreRoute() {
  return <HelpCentrePage />;
}
