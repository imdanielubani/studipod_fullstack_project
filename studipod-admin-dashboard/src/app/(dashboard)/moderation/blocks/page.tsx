import type { Metadata } from 'next';

import { BlocksPage } from '@/features/moderation-management/components/blocks/blocks-page';

export const metadata: Metadata = { title: 'Blocks' };

export default function BlocksRoute() {
  return <BlocksPage />;
}
