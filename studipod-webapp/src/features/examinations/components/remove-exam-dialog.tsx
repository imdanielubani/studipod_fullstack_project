'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';

type RemoveExamDialogProps = {
  open: boolean;
  /** Kept after closing, so the title doesn't change while the dialog animates out. */
  examName: string;
  /** Removing is under way: Remove waits and Cancel is locked. */
  isRemoving?: boolean;
  /** Why the last try failed; the popup stays open so it can be tried again. */
  error?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
  /** Once closed: where focus goes next (the More button, or the page heading). */
  onClosed: () => void;
};

/**
 * Remove exam (design "remove exam (popup)" / "(sheet)"): a centred popup on tablet and
 * desktop, a centred card on phones with Remove on top. Cancel takes the first focus, so
 * Enter never removes by accident.
 */
export function RemoveExamDialog({
  open,
  examName,
  isRemoving = false,
  error = null,
  onCancel,
  onConfirm,
  onClosed,
}: RemoveExamDialogProps) {
  const t = useTranslations('Exams.remove');
  const titleId = useId();
  const bodyId = useId();

  return (
    <Dialog
      open={open}
      isAlert
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={isRemoving ? () => undefined : onCancel}
      onClosed={onClosed}
    >
      <span
        aria-hidden
        className="grid size-11 animate-pop place-items-center rounded-full bg-danger-bg text-icon-danger"
      >
        <ShellIcon name="trash" size={22} />
      </span>
      <h2 id={titleId} className="text-h3 font-semibold text-fg">
        {t('title', { exam: examName })}
      </h2>
      <p id={bodyId} className="text-body-md text-fg-secondary">
        {t('body')}
      </p>
      {error ? (
        <Alert tone="danger" title={t('errorTitle')} className="animate-fade-in">
          {error}
        </Alert>
      ) : null}
      <DialogActions>
        <Button
          variant="secondary"
          size="md"
          onClick={onCancel}
          disabled={isRemoving}
          data-autofocus
          className="h-12 md:h-10"
        >
          {t('cancel')}
        </Button>
        <Button
          variant="danger"
          size="md"
          onClick={onConfirm}
          isLoading={isRemoving}
          loadingLabel={t('removing')}
          className="h-12 md:h-10"
        >
          {t('confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
