'use client';

import { ComposerOverlay } from './composer/composer-overlay';
import { CommentsOverlay } from './post/comments-overlay';
import { LikedByOverlay } from './post/liked-by';
import { PostViewerOverlay } from './post/post-viewer';
import { ShareOverlay } from './post/share-overlay';
import { BlockOverlay } from './safety/block-overlay';
import { DeletePostOverlay } from './safety/delete-post';
import { PostMenuOverlay } from './safety/post-menu';
import { ReportOverlay } from './safety/report-overlay';
import { StoryCreateOverlay } from './stories/story-create';
import { StoryViewerOverlay } from './stories/story-viewer';

/**
 * Every Feed popup and sheet (stories too), mounted once by the Feed and profile layouts. Each overlay
 * reads `useFeedUi` and shows itself when it is the open one, so any screen can open them.
 */
export function FeedOverlayHost() {
  return (
    <>
      <ComposerOverlay />
      <PostViewerOverlay />
      <CommentsOverlay />
      <LikedByOverlay />
      <ShareOverlay />
      <PostMenuOverlay />
      <DeletePostOverlay />
      <ReportOverlay />
      <BlockOverlay />
      <StoryViewerOverlay />
      <StoryCreateOverlay />
    </>
  );
}
