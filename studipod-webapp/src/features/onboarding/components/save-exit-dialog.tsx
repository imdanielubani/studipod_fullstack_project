'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { IconBadge } from '@/components/ui/icon-badge';
import { FailureAlert } from '@/features/authentication/components/failure-alert';
import { useLogOut } from '@/features/authentication/hooks/use-log-out';

import { useSaveOpenStep } from '../hooks/use-exit-draft';

/**
 * "Save and finish later?". Save & exit saves the step that is open (when it is complete
 * enough to save) and then logs the candidate out: onboarding is required, so there is no
 * app to leave for. Every earlier step was saved on Continue, and logging in again resumes
 * where they stopped. If that save fails, the popup says so and offers to log out without
 * it; if logging out fails, it says why.
 * Tablet and desktop: 460px popup with the save badge. Phones: sheet without the badge.
 */
export function SaveExitDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('Onboarding.SaveExit');
  const saveOpenStep = useSaveOpenStep();
  const [isSaving, setIsSaving] = useState(false);
  const [hasError, setHasError] = useState(false);

  const { logOut, isLoggingOut, failure } = useLogOut();
  const leave = () => {
    setHasError(false);
    void logOut({ allDevices: false });
  };
  const isBusy = isSaving || isLoggingOut;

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
    setIsSaving(false);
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
      onDismiss={isBusy ? undefined : close}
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
      {failure ? <FailureAlert failure={failure} /> : null}
      <DialogActions>
        <Button variant="secondary" onClick={close} disabled={isBusy}>
          {t('keepGoing')}
        </Button>
        {hasError ? (
          <Button variant="secondary" onClick={leave} disabled={isBusy}>
            {t('leaveWithoutSaving')}
          </Button>
        ) : null}
        <Button
          isLoading={isBusy}
          loadingLabel={isLoggingOut ? t('loggingOut') : t('saving')}
          onClick={() => void saveAndLeave()}
        >
          {hasError ? t('tryAgain') : t('confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
