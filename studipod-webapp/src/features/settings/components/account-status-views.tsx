'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { IconBadge } from '@/components/ui/icon-badge';
import { ROUTES } from '@/constants/routes';
import { AuthHeading } from '@/features/authentication/components/auth-parts';
import { AuthShell } from '@/features/authentication/components/auth-shell';
import { useSessionStore } from '@/stores/session-store';

/**
 * Welcome back (design "Account — restored"): StudiPod closed the account on request, and
 * logging in within 30 days reopened it. Sessions cancelled when it closed stay cancelled.
 */
export function AccountRestoredView() {
  const t = useTranslations('Settings.Account');
  const candidate = useSessionStore((state) => state.session?.candidate ?? null);

  return (
    <AuthShell>
      <AuthHeading
        badge={<IconBadge icon="/icons/ui/check-32-success.svg" size="lg" tone="success" />}
        title={
          candidate?.firstName
            ? t('restoredTitle', { name: candidate.firstName })
            : t('restoredTitleNoName')
        }
        subtitle={t('restoredBody')}
      />
      <Link href={ROUTES.home} className={buttonVariants({ fullWidth: true })}>
        {t('home')}
      </Link>
      {candidate?.email ? (
        <p className="text-body-sm text-fg-secondary">
          {t('restoredSentTo', { email: candidate.email })}
        </p>
      ) : null}
    </AuthShell>
  );
}
