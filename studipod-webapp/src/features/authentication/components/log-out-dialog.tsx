'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { IconBadge } from '@/components/ui/icon-badge';
import { LOGIN_REASONS, ROUTES } from '@/constants/routes';
import { useSessionStore } from '@/stores/session-store';

import { loadAuthApi } from '../api';
import { classifyAuthError, type AuthFailure } from '../lib/errors';
import { FailureAlert } from './failure-alert';

type LogOutDialogProps = { open: boolean; onClose: () => void };

/**
 * Log out (design 10 · Log out): Confirm and Logging out. Opened from the avatar menu.
 * Popup on tablet and desktop, bottom sheet on phones. Ends on Log in with the "You’ve logged out" toast.
 */
export function LogOutDialog({ open, onClose }: LogOutDialogProps) {
  const t = useTranslations('Auth.LogOut');
  const router = useRouter();
  const titleId = useId();
  const bodyId = useId();
  const clearSession = useSessionStore((state) => state.clearSession);
  const [allDevices, setAllDevices] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [failure, setFailure] = useState<AuthFailure | null>(null);

  const logOut = async () => {
    setIsLoggingOut(true);
    setFailure(null);
    try {
      const api = await loadAuthApi();
      await api.logOut({ allDevices });
      clearSession();
      router.replace(`${ROUTES.login}?reason=${LOGIN_REASONS.signedOut}` as typeof ROUTES.login);
    } catch (error: unknown) {
      setFailure(classifyAuthError(error));
      setIsLoggingOut(false);
    }
  };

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
