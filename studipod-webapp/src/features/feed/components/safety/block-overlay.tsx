'use client';

import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { cn } from '@/lib/utilities/cn';

import { useFeedStore } from '../../lib/feed-store';
import { findFeedPerson } from '../../lib/feed-people';
import { closeOverlay, useOverlaySnapshot } from '../post/overlay-return';
import { useSafetyToasts } from './use-safety-toasts';

/**
 * Block (design "Block (popup)", a sheet on phones; posts and profiles): "Block Ifeoma
 * Nwosu?", what blocking does (and that you stop being partners, for a partner), and that
 * they are never told. StudiPod's safety team hears about every block. Blocking closes the
 * viewer too, since their post is gone.
 */
export function BlockOverlay() {
  const t = useTranslations('Feed.Block');
  const titleId = useId();
  const bodyId = useId();
  const toasts = useSafetyToasts();
  const isOnProfile = usePathname().startsWith('/people/');
  const block = useFeedStore((state) => state.block);
  const { overlay, shown } = useOverlaySnapshot('block');
  const person = shown ? findFeedPerson(shown.personId) : undefined;
  const name = person?.name ?? '';

  return (
    <Dialog
      open={!!overlay && !!person}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={() => closeOverlay()}
      isAlert
      isSheetOnPhone
    >
      <div className={cn('flex flex-col gap-2', isOnProfile && 'gap-1 md:gap-1.5')}>
        <h2
          id={titleId}
          className={cn('text-h3 font-semibold text-fg', isOnProfile && 'max-md:text-h4')}
        >
          {t('title', { name })}
        </h2>
        <p
          id={bodyId}
          className={cn('text-body-md text-fg-secondary', isOnProfile && 'max-md:text-body-sm')}
        >
          {person?.relationship === 'partner' ? t('bodyPartner') : t('body')}
        </p>
        {/* The profile's own Block (design "Profile — Block") keeps to the title and line. */}
        {isOnProfile ? null : <p className="text-body-sm text-fg-tertiary">{t('staffNote')}</p>}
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
            if (!person) return;
            block(person.id);
            toasts.blocked(person, { isOnProfile });
            closeOverlay({ isFinal: true });
          }}
        >
          {t('confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
