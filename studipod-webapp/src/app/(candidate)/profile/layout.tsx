import type { ReactNode } from 'react';

import { FeedOverlayHost } from '@/features/feed/components/feed-overlay-host';

/** Your profile shares the Feed's popups and sheets (post viewer, new post, share…). */
export default function ProfileLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <FeedOverlayHost />
    </>
  );
}
