import type { ReactNode } from 'react';

import { FeedOverlayHost } from '@/features/feed/components/feed-overlay-host';

/** Profiles share the Feed's popups and sheets (new post, post viewer, share, report…). */
export default function PeopleLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <FeedOverlayHost />
    </>
  );
}
