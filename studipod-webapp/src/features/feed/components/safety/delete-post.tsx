'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';

import { isFeedLive } from '../../api';
import { useRefreshFeed } from '../../hooks/use-feed-queries';
import { useFeedStore } from '../../lib/feed-store';
import { closeOverlay, useOverlaySnapshot } from '../post/overlay-return';
import { useSafetyToasts } from './use-safety-toasts';

/**
 * Delete post (design "Delete post (popup)", a sheet on phones): "Delete this post?", what
 * goes with it, and Cancel or Delete post. Deleting removes it from the feed and your
 * profile, and the viewer it was opened from closes.
 */
/** Long enough for the delete to reach the server before the Feed reloads. */
const RELOAD_AFTER_DELETE_MS = 1500;

export function DeletePostOverlay() {
  const t = useTranslations('Feed.Menu.Delete');
  const titleId = useId();
  const bodyId = useId();
  const toasts = useSafetyToasts();
  const deletePost = useFeedStore((state) => state.deletePost);
  const refresh = useRefreshFeed();
  // With the API, the lists reload once the server has it gone (counts on profiles too).
  const reloadSoon = () => {
    if (isFeedLive()) window.setTimeout(refresh, RELOAD_AFTER_DELETE_MS);
  };
  const { overlay, shown } = useOverlaySnapshot('deletePost');

  return (
    <Dialog
      open={!!overlay}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={() => closeOverlay()}
      isAlert
      isSheetOnPhone
    >
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('title')}
        </h2>
        <p id={bodyId} className="text-body-md text-fg-secondary">
          {t('body')}
        </p>
      </div>
      <DialogActions>
        <Button
          variant="secondary"
          size="md"
          className="h-12 md:h-10"
          onClick={() => closeOverlay()}
        >
          {t('cancel')}
        </Button>
        <Button
          variant="danger"
          size="md"
          className="h-12 md:h-10"
          onClick={() => {
            if (!shown) return;
            deletePost(shown.postId);
            reloadSoon();
            toasts.postDeleted();
            closeOverlay({ isFinal: true });
          }}
        >
          {t('confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
