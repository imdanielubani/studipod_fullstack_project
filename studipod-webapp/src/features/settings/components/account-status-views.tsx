'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { IconBadge } from '@/components/ui/icon-badge';
import { ROUTES } from '@/constants/routes';
import { AuthHeading } from '@/features/authentication/components/auth-parts';
import { AuthShell } from '@/features/authentication/components/auth-shell';

import { DELETION_GRACE_DAYS, addDays, formatDay } from '../lib/sample-settings';
import { useSettingsStore } from '../lib/settings-store';

/**
 * Account scheduled for deletion (design "Account — scheduled for deletion"): shown signed
 * out after Delete account. Logging in before the date keeps the account.
 */
export function DeletionScheduledView() {
  const t = useTranslations('Settings.Account');
  const email = useSettingsStore((state) => state.personal.email);
  const date = formatDay(addDays(new Date(), DELETION_GRACE_DAYS), { withYear: true });

  return (
    <AuthShell>
      <AuthHeading
        badge={<IconBadge icon="/icons/ui/clock-28-warning.svg" size="md" tone="warning" />}
        title={t('scheduledTitle')}
        subtitle={t('scheduledBody', { date })}
      />
      <Link
        href={
          `${ROUTES.login}?next=${encodeURIComponent(ROUTES.accountRestored)}` as typeof ROUTES.login
        }
        className={buttonVariants({ fullWidth: true })}
      >
        {t('keep')}
      </Link>
      <p className="text-body-sm text-fg-secondary">{t('sentTo', { email })}</p>
    </AuthShell>
  );
}

/**
 * Welcome back (design "Account — restored"): logging in within 30 days kept the account.
 * Sessions cancelled by the deletion stay cancelled.
 */
export function AccountRestoredView() {
  const t = useTranslations('Settings.Account');
  const personal = useSettingsStore((state) => state.personal);

  return (
    <AuthShell>
      <AuthHeading
        badge={<IconBadge icon="/icons/ui/check-32-success.svg" size="lg" tone="success" />}
        title={t('restoredTitle', { name: personal.firstName })}
        subtitle={t('restoredBody')}
      />
      <Link href={ROUTES.home} className={buttonVariants({ fullWidth: true })}>
        {t('home')}
      </Link>
      <p className="text-body-sm text-fg-secondary">
        {t('restoredSentTo', { email: personal.email })}
      </p>
    </AuthShell>
  );
}
