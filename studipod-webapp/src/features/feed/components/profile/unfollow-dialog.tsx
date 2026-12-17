'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { ShellIcon } from '@/components/ui/icon';

import type { FeedPerson } from '../../lib/types';

type UnfollowDialogProps = {
  person: FeedPerson | null;
  onCancel: () => void;
  onConfirm: () => void;
};

/**
 * "Unfollow Chidi Okafor?" (design "Unfollow (popup)", "Unfollow (sheet)"): a popup on tablet
 * and desktop, a sheet on phones with Unfollow above Cancel. You stay study partners.
 */
export function UnfollowDialog({ person, onCancel, onConfirm }: UnfollowDialogProps) {
  const t = useTranslations('Feed.ProfileMenu');
  const titleId = useId();
  const bodyId = useId();
  return (
    <Dialog
      open={person !== null}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={onCancel}
      isSheetOnPhone
      isAlert
    >
      <div className="flex items-start justify-between gap-4">
        <h2 id={titleId} className="text-h4 font-semibold text-fg md:text-h3">
          {person ? t('unfollowTitle', { name: person.name }) : null}
        </h2>
        <button
          type="button"
          onClick={onCancel}
          aria-label={t('close')}
          className="-m-1 grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-icon transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none max-md:hidden"
        >
          <ShellIcon name="x" size={18} />
        </button>
      </div>
      <p id={bodyId} className="-mt-2 text-body-md text-fg-secondary">
        {t('unfollowBody')}
      </p>
      <DialogActions>
        <Button
          variant="secondary"
          size="md"
          onClick={onCancel}
          className="max-md:h-12"
          data-autofocus
        >
          {t('cancel')}
        </Button>
        <Button variant="danger" size="md" onClick={onConfirm} className="max-md:h-12">
          {t('unfollow')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
