'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

export type Confirmation = {
  title: string;
  body: string;
  /** The confirming button; without it only OK shows (an explanation, not a question). */
  action?: string;
  isDanger?: boolean;
  icon: ShellIconName;
  onConfirm?: () => void;
};

/** A centred popup that asks before something that can't be taken back (Leave, Delete, Remove). */
export function ConfirmDialog({
  confirmation,
  isBusy = false,
  onCancel,
}: {
  confirmation: Confirmation | null;
  isBusy?: boolean;
  onCancel: () => void;
}) {
  const t = useTranslations('Groups.confirm');
  const titleId = useId();
  const bodyId = useId();
  // Keeps the words on screen while the popup fades out.
  const [shown, setShown] = useState(confirmation);
  if (confirmation && confirmation !== shown) setShown(confirmation);

  return (
    <Dialog
      open={confirmation !== null}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={isBusy ? undefined : onCancel}
      isAlert
    >
      {shown ? (
        <>
          <span
            aria-hidden
            className={cn(
              'grid size-11 animate-pop place-items-center rounded-full motion-reduce:animate-fade-in',
              shown.isDanger ? 'bg-danger-bg text-icon-danger' : 'bg-brand-soft text-icon-brand',
            )}
          >
            <ShellIcon name={shown.icon} size={22} />
          </span>
          <div className="flex flex-col gap-2">
            <h2 id={titleId} className="text-h3 font-semibold text-fg">
              {shown.title}
            </h2>
            <p id={bodyId} className="text-body-md text-fg-secondary">
              {shown.body}
            </p>
          </div>
          <DialogActions>
            {shown.action ? (
              <>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={onCancel}
                  disabled={isBusy}
                  className="max-md:h-12"
                >
                  {t('cancel')}
                </Button>
                <Button
                  variant={shown.isDanger ? 'danger' : 'primary'}
                  size="md"
                  isLoading={isBusy}
                  onClick={shown.onConfirm}
                  data-autofocus
                  className="max-md:h-12"
                >
                  {shown.action}
                </Button>
              </>
            ) : (
              <Button size="md" onClick={onCancel} data-autofocus className="max-md:h-12">
                {t('ok')}
              </Button>
            )}
          </DialogActions>
        </>
      ) : null}
    </Dialog>
  );
}
