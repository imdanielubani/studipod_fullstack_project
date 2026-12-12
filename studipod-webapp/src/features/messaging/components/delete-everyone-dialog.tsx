'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';

/** The message being deleted: its words, quoted in the popup. */
export type DeletedMessage = { id: string; text: string };

type DeleteEveryoneDialogProps = {
  message: DeletedMessage | null;
  /** Who else loses it: the other person, or "the group". */
  audience: string;
  onCancel: () => void;
  onConfirm: (message: DeletedMessage) => void;
};

/**
 * "Delete for everyone?": it can't be undone, so it asks first (an alert dialog, Cancel
 * focused). The message stays quoted while the popup closes.
 */
export function DeleteEveryoneDialog({
  message,
  audience,
  onCancel,
  onConfirm,
}: DeleteEveryoneDialogProps) {
  const t = useTranslations('Messages.deleteEveryone');
  const titleId = useId();
  const bodyId = useId();
  const [shown, setShown] = useState(message);
  if (message && message !== shown) setShown(message);

  return (
    <Dialog
      open={message !== null}
      isAlert
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={onCancel}
    >
      {shown ? (
        <>
          <div className="flex flex-col gap-2">
            <span
              aria-hidden
              className="mb-3 grid size-11 animate-pop place-items-center rounded-full bg-danger-bg text-icon-danger"
            >
              <ShellIcon name="trash" size={22} />
            </span>
            <h2 id={titleId} className="text-h3 font-semibold text-fg">
              {t('title')}
            </h2>
            <p id={bodyId} className="text-body-md text-fg-secondary">
              {t('body', { audience })}
            </p>
            <p className="line-clamp-3 rounded-lg bg-canvas px-3 py-2.5 text-body-sm break-words text-fg-secondary">
              “{shown.text}”
            </p>
          </div>
          <DialogActions>
            <Button
              variant="secondary"
              size="md"
              onClick={onCancel}
              data-autofocus
              className="max-md:h-12"
            >
              {t('cancel')}
            </Button>
            <Button
              variant="danger"
              size="md"
              onClick={() => onConfirm(shown)}
              className="max-md:h-12"
            >
              {t('confirm')}
            </Button>
          </DialogActions>
        </>
      ) : null}
    </Dialog>
  );
}
