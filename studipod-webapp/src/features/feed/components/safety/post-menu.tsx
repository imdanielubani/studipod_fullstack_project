'use client';

import { useTranslations } from 'next-intl';

import { ActionMenu } from '../post/action-menu';
import { closeOverlay, useOverlaySnapshot } from '../post/overlay-return';
import { useFeedPost } from '../post/post-lookup';
import { usePostMenuItems } from './post-menu-items';

/** The ⋯ button a post's menu hangs from (set on the post header's button). */
function triggerFor(postId: string): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  // The button just pressed, when the browser focused it; otherwise the first match.
  const active = document.activeElement;
  if (active instanceof HTMLElement && active.dataset.postMenuTrigger === postId) return active;
  return document.querySelector<HTMLElement>(`[data-post-menu-trigger="${CSS.escape(postId)}"]`);
}

/**
 * The ⋯ menu on a post (design 20B section 8, "Your post menu" and "Post menu (someone
 * else’s post)"). Tablet and desktop: a menu under the ⋯ button. Phones: a bottom sheet.
 */
export function PostMenuOverlay() {
  const t = useTranslations('Feed.Menu');
  const { overlay, shown } = useOverlaySnapshot('postMenu');
  const post = useFeedPost(shown?.postId ?? '');
  const items = usePostMenuItems(post, { variant: 'feed' });
  const anchor = shown ? triggerFor(shown.postId) : null;

  return (
    <ActionMenu
      open={!!overlay && !!post}
      label={t('label')}
      items={items}
      anchor={anchor}
      cancelLabel={t('cancel')}
      // Items close the menu first, then open whatever comes next (Report, Block, Delete).
      onClose={() => closeOverlay()}
    />
  );
}
