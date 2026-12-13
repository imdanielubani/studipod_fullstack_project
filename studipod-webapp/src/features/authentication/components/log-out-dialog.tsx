'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { IconBadge } from '@/components/ui/icon-badge';

import { useLogOut } from '../hooks/use-log-out';
import { FailureAlert } from './failure-alert';

type LogOutDialogProps = { open: boolean; onClose: () => void };

/**
 * Log out (design 10 · Log out): Confirm and Logging out. Opened from the avatar menu.
 * Centred popup on every screen. Ends on Log in with the "You’ve logged out" toast.
 */
export function LogOutDialog({ open, onClose }: LogOutDialogProps) {
  const t = useTranslations('Auth.LogOut');
  const titleId = useId();
  const bodyId = useId();
  const [allDevices, setAllDevices] = useState(false);
  const { logOut: endSession, isLoggingOut, failure } = useLogOut();
  const logOut = () => endSession({ allDevices });

  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={isLoggingOut ? undefined : onClose}
    >
      <div className="flex flex-col gap-4">
        <IconBadge icon="/icons/ui/logout-22-brand.svg" size="sm" tone="brand" />
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('title')}
        </h2>
        <p id={bodyId} className="text-body-md text-fg-secondary">
          {t('body')}
        </p>
      </div>
      {failure ? <FailureAlert failure={failure} /> : null}
      <Checkbox
        label={t('allDevices')}
        checked={allDevices}
        onChange={(event) => setAllDevices(event.target.checked)}
        disabled={isLoggingOut}
      />
      <DialogActions>
        <Button variant="secondary" onClick={onClose} disabled={isLoggingOut}>
          {t('cancel')}
        </Button>
        <Button
          onClick={() => void logOut()}
          isLoading={isLoggingOut}
          loadingLabel={t('confirming')}
        >
          {t('confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
