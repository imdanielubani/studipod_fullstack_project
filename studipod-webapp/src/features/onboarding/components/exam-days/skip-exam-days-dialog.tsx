'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { IconBadge } from '@/components/ui/icon-badge';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';

type SkipExamDaysDialogProps = {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

/**
 * "Skip exam days?" (design 2.6). Tablet and desktop: a 460px popup with the clock badge.
 * Phones: a sheet with shorter copy, no badge, and Skip for now above Go back.
 */
export function SkipExamDaysDialog({ open, onCancel, onConfirm }: SkipExamDaysDialogProps) {
  const t = useTranslations('Onboarding.ExamDays.Skip');
  const isWide = useMediaQuery(TABLET_UP);
  const titleId = useId();
  const bodyId = useId();

  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={onCancel}
      className="md:w-[460px]"
      contentClassName="pb-[max(32px,env(safe-area-inset-bottom))]"
    >
      {isWide ? (
        <IconBadge icon="/icons/onboarding/clock-22-warning.svg" size="sm" tone="warning" />
      ) : null}
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('title')}
        </h2>
        <p id={bodyId} className="text-body-md text-fg-secondary">
          {isWide ? t('body') : t('bodyShort')}
        </p>
      </div>
      <DialogActions>
        <Button variant="secondary" onClick={onCancel}>
          {t('goBack')}
        </Button>
        <Button onClick={onConfirm}>{t('confirm')}</Button>
      </DialogActions>
    </Dialog>
  );
}
