'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Dialog } from '@/components/ui/dialog';
import { cn } from '@/lib/utilities/cn';

import { useFeedStore } from '../../lib/feed-store';
import { profileHref } from '../../lib/feed-routes';
import { useFeedUi } from '../../lib/feed-ui-store';
import { ME_ID } from '../../lib/feed-people';
import type { FeedReel } from '../../lib/types';
import { useSafetyToasts } from '../safety/use-safety-toasts';

type ReelOptionsProps = {
  reel: FeedReel | null;
  onClose: () => void;
};

const ITEM =
  'flex h-[52px] w-full cursor-pointer items-center px-5 text-left text-body-md transition-colors duration-150 ease-out hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none active:bg-subtle md:justify-center md:px-4 md:text-center md:text-body-sm';

/**
 * Reel options (design "Overlay / Reel options"): Report reel in red, Not interested, Copy
 * link and Cancel. A small popup on tablet and desktop, a bottom sheet on phones. Your own
 * reel offers the link and your profile instead.
 */
export function ReelOptions({ reel, onClose }: ReelOptionsProps) {
  const t = useTranslations('Feed.Reels.Options');
  const toasts = useSafetyToasts();
  const titleId = useId();
  const router = useRouter();
  const open = useFeedUi((state) => state.open);
  const markNotInterested = useFeedStore((state) => state.markNotInterested);
  // The last reel stays while the popup plays its closing animation.
  const [shown, setShown] = useState(reel);
  if (reel && reel !== shown) setShown(reel);
  const isOwn = shown?.authorId === ME_ID;

  const run = (action: (target: FeedReel) => void) => () => {
    if (!reel) return;
    onClose();
    action(reel);
  };

  const onReport = run((target) =>
    open({ kind: 'report', target: { type: 'reel', id: target.id } }),
  );
  const onNotInterested = run((target) => {
    markNotInterested(target.id);
    toasts.notInterested('reel');
  });
  const onCopyLink = run((target) => void toasts.copyLink({ type: 'reel', id: target.id }));
  const onProfile = run((target) => router.push(profileHref(target.authorId)));

  return (
    <Dialog
      open={reel !== null}
      labelledBy={titleId}
      onDismiss={onClose}
      isSheetOnPhone
      className="md:w-[400px] md:rounded-xl"
      contentClassName="gap-0 px-0 pt-3 md:gap-0 md:p-0"
    >
      <h2 id={titleId} className="sr-only">
        {t('title')}
      </h2>
      <ul className="flex flex-col pt-2 md:divide-y md:divide-line md:pt-0">
        {isOwn ? null : (
          <>
            <li>
              <button
                type="button"
                onClick={onReport}
                className={cn(ITEM, 'font-medium text-[#e11d48]')}
              >
                {t('report')}
              </button>
            </li>
            <li>
              <button type="button" onClick={onNotInterested} className={cn(ITEM, 'text-fg')}>
                {t('notInterested')}
              </button>
            </li>
          </>
        )}
        <li>
          <button type="button" onClick={onCopyLink} className={cn(ITEM, 'text-fg')}>
            {t('copyLink')}
          </button>
        </li>
        {isOwn ? (
          <li>
            <button type="button" onClick={onProfile} className={cn(ITEM, 'text-fg')}>
              {t('goToProfile')}
            </button>
          </li>
        ) : null}
        <li>
          <button type="button" data-autofocus onClick={onClose} className={cn(ITEM, 'text-fg')}>
            {t('cancel')}
          </button>
        </li>
      </ul>
    </Dialog>
  );
}
