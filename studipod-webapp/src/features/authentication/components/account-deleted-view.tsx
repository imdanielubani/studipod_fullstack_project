'use client';

import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { IconBadge } from '@/components/ui/icon-badge';
import { MARKETING_SITE_URL } from '@/constants/routes';
import { useSessionStore } from '@/stores/session-store';

import { AuthHeading } from './auth-parts';
import { AuthShell } from './auth-shell';

/** Account deleted (design 10 · Account deleted): shown after Delete account succeeds. */
export function AccountDeletedView() {
  const t = useTranslations('Auth.Deleted');
  const email = useSessionStore((state) => state.deletedEmail);

  return (
    <AuthShell>
      <AuthHeading
        badge={<IconBadge icon="/icons/ui/check-32-strong.svg" size="lg" tone="neutral" />}
        title={t('title')}
        subtitle={email ? t('body', { email }) : t('bodyNoEmail')}
      />
      <a
        href={MARKETING_SITE_URL}
        className={buttonVariants({ variant: 'secondary', fullWidth: true })}
      >
        {t('home')}
      </a>
    </AuthShell>
  );
}
