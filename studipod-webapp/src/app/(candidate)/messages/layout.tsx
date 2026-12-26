import type { ReactNode } from 'react';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { StoryViewerOverlay } from '@/features/feed/components/stories/story-viewer';
import { MessagesFrame } from '@/features/messaging/components/messages-frame';

/**
 * Messages and every conversation share one frame, so the list keeps its filter, search and
 * scroll while conversations change. The pages only name the tab. A reply to a story opens
 * that story over Messages.
 */
export default function MessagesLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PageTransition>
        {/* The frame reads the address bar, so it renders on the client. */}
        <Suspense>
          <MessagesFrame />
        </Suspense>
        {children}
      </PageTransition>
      <StoryViewerOverlay />
    </>
  );
}
