'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';

import { useFeedStore } from '../../lib/feed-store';
import { findFeedPerson } from '../../lib/sample-feed';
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
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('title', { name })}
        </h2>
        <p id={bodyId} className="text-body-md text-fg-secondary">
          {person?.relationship === 'partner' ? t('bodyPartner') : t('body')}
        </p>
        <p className="text-body-sm text-fg-tertiary">{t('staffNote')}</p>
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
            toasts.blocked(person);
            closeOverlay({ isFinal: true });
          }}
        >
          {t('confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
