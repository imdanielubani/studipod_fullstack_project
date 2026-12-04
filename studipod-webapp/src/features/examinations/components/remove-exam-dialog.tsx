'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';

type RemoveExamDialogProps = {
  open: boolean;
  /** Kept after closing, so the title doesn't change while the dialog animates out. */
  examName: string;
  onCancel: () => void;
  onConfirm: () => void;
  /** Once closed: where focus goes next (the More button, or the page heading). */
  onClosed: () => void;
};

/**
 * Remove exam (design "remove exam (popup)" / "(sheet)"): a centred popup on tablet and
 * desktop, a bottom sheet on phones with Remove on top. Cancel takes the first focus, so
 * Enter never removes by accident.
 */
export function RemoveExamDialog({
  open,
  examName,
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
      onDismiss={onCancel}
      onClosed={onClosed}
      contentClassName="pb-[max(24px,env(safe-area-inset-bottom))]"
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
      <DialogActions>
        <Button
          variant="secondary"
          size="md"
          onClick={onCancel}
          data-autofocus
          className="h-12 md:h-10"
        >
          {t('cancel')}
        </Button>
        <Button variant="danger" size="md" onClick={onConfirm} className="h-12 md:h-10">
          {t('confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
