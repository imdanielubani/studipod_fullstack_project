'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { Button } from '@/components/ui/button';
import { IconBadge } from '@/components/ui/icon-badge';
import { ROUTES } from '@/constants/routes';
import { loadAuthApi } from '@/features/authentication/api';
import { AuthHeading } from '@/features/authentication/components/auth-parts';
import { AuthShell } from '@/features/authentication/components/auth-shell';
import { isApiError } from '@/lib/api/api-error';
import { useSessionStore } from '@/stores/session-store';

import { ACCOUNT_ERROR_CODES as CODES, loadAccountApi } from '../api/account';
import { accountKeys } from '../hooks/use-account';
import { settingsHref } from '../lib/sections';
import { useSettingsStore } from '../lib/settings-store';

const CONFIRM_PATH = '/confirm-email';

/**
 * Opening the link emailed to a new address. The token leaves the address bar straight away.
 * When this browser is still logged in (the refresh cookie), the session is restored first so
 * this device stays logged in; every other device is logged out by the change.
 */
async function confirm(token: string) {
  if (!useSessionStore.getState().session) {
    try {
      useSessionStore.getState().setSession(await (await loadAuthApi()).refresh());
    } catch {
      // Not logged in here: the change still happens, and every device logs in again.
    }
  }
  return (await loadAccountApi()).confirmEmailChange(token);
}

export function ConfirmEmail({ token }: { token: string | null }) {
  const t = useTranslations('Settings.ConfirmEmail');
  const router = useRouter();
  const queryClient = useQueryClient();
  const isSignedIn = useSessionStore((state) => state.session !== null);

  // The link is used once: never refetched, never retried on its own.
  const result = useQuery({
    queryKey: ['settings', 'confirm-email', token],
    queryFn: () => confirm(token ?? ''),
    enabled: Boolean(token),
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState(null, '', CONFIRM_PATH);
    }
  }, []);

  const changedEmail = result.data?.email;
  useEffect(() => {
    if (!changedEmail) return;
    const { session, updateCandidate } = useSessionStore.getState();
    if (session)
      updateCandidate({ ...session.candidate, email: changedEmail, emailVerified: true });
    useSettingsStore.getState().update('personal', { email: changedEmail });
    void queryClient.invalidateQueries({ queryKey: accountKeys.all });
  }, [changedEmail, queryClient]);

  const next = isSignedIn ? (
    <Button fullWidth onClick={() => router.push(settingsHref('personal'))}>
      {t('toSettings')}
    </Button>
  ) : (
    <Button fullWidth onClick={() => router.push(ROUTES.login)}>
      {t('logIn')}
    </Button>
  );

  if (result.isSuccess) {
    return (
      <AuthShell centreOnMobile>
        <AuthHeading
          badge={<IconBadge icon="/icons/ui/check-32-success.svg" size="lg" tone="success" />}
          title={t('doneTitle')}
          subtitle={t('doneBody', { email: result.data.email })}
        />
        {next}
      </AuthShell>
    );
  }

  const code = result.isError && isApiError(result.error) ? result.error.code : null;
  if (!token || code === CODES.linkInvalid) {
    return (
      <AuthShell centreOnMobile>
        <AuthHeading
          badge={<IconBadge icon="/icons/ui/clock-28-warning.svg" size="md" tone="warning" />}
          title={t('expiredTitle')}
          subtitle={t('expiredBody')}
        />
        {next}
      </AuthShell>
    );
  }

  if (result.isError) {
    const isTaken = code === CODES.emailAlreadyRegistered;
    return (
      <AuthShell centreOnMobile>
        <AuthHeading
          badge={<IconBadge icon="/icons/ui/alert-20-warning.svg" size="md" tone="warning" />}
          title={isTaken ? t('takenTitle') : t('failedTitle')}
          subtitle={isTaken ? t('takenBody') : t('failedBody')}
        />
        {isTaken ? (
          next
        ) : (
          <Button fullWidth onClick={() => void result.refetch()} isLoading={result.isFetching}>
            {t('retry')}
          </Button>
        )}
      </AuthShell>
    );
  }

  return (
    <AuthShell centreOnMobile>
      <div role="status" aria-busy="true">
        <AuthHeading
          badge={
            <IconBadge
              icon="/icons/ui/mail-28-brand.svg"
              size="md"
              tone="brand"
              className="motion-safe:animate-pulse"
            />
          }
          title={t('checkingTitle')}
          subtitle={t('checkingBody')}
        />
      </div>
    </AuthShell>
  );
}
