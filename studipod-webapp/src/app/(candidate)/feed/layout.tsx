import type { ReactNode } from 'react';

import { FeedOverlayHost } from '@/features/feed/components/feed-overlay-host';

/** Feed screens share one set of popups and sheets (new post, post viewer, share, report…). */
export default function FeedLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <FeedOverlayHost />
    </>
  );
}
