'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { IconBadge } from '@/components/ui/icon-badge';
import { ROUTES } from '@/constants/routes';

import { useSaveOpenStep } from '../hooks/use-exit-draft';

/**
 * "Save and finish later?". Save & exit saves the step that is open (when it is complete
 * enough to save) and then leaves for Home; every earlier step was saved on Continue. If
 * that save fails, the popup says so and offers to leave without it.
 * Tablet and desktop: 460px popup with the save badge. Phones: sheet without the badge.
 */
export function SaveExitDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('Onboarding.SaveExit');
  const router = useRouter();
  const saveOpenStep = useSaveOpenStep();
  const [isSaving, setIsSaving] = useState(false);
  const [hasError, setHasError] = useState(false);

  const leave = () => router.push(ROUTES.home);

  const saveAndLeave = async () => {
    setIsSaving(true);
    setHasError(false);
    try {
      await saveOpenStep();
    } catch {
      setIsSaving(false);
      setHasError(true);
      return;
    }
    leave();
  };

  const close = () => {
    setHasError(false);
    onClose();
  };

  return (
    <Dialog
      open={open}
      labelledBy="save-exit-title"
      describedBy="save-exit-body"
      onDismiss={close}
      className="md:w-[460px]"
    >
      <IconBadge
        icon="/icons/onboarding/save-22-brand.svg"
        size="sm"
        tone="brand"
        className="hidden md:grid"
      />
      <div className="flex flex-col gap-2">
        <h2 id="save-exit-title" className="text-h3 font-semibold text-fg">
          {t('title')}
        </h2>
        <p id="save-exit-body" className="text-body-md text-fg-secondary">
          {t('body')}
        </p>
      </div>
      {hasError ? (
        <Alert tone="danger" title={t('errorTitle')}>
          {t('errorBody')}
        </Alert>
      ) : null}
      <DialogActions>
        <Button variant="secondary" onClick={close} disabled={isSaving}>
          {t('keepGoing')}
        </Button>
        {hasError ? (
          <Button variant="secondary" onClick={leave}>
            {t('leaveWithoutSaving')}
          </Button>
        ) : null}
        <Button isLoading={isSaving} loadingLabel={t('saving')} onClick={() => void saveAndLeave()}>
          {hasError ? t('tryAgain') : t('confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
