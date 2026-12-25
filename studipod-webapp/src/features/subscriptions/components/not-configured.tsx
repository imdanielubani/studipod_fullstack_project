'use client';

import { useTranslations } from 'next-intl';

import { Alert } from '@/components/ui/alert';

/** Payments aren't set up yet: nothing can be bought, and nothing has been charged. */
export function NotConfiguredAlert({ supportEmail }: { supportEmail?: string }) {
  const t = useTranslations('Billing.NotConfigured');
  return (
    <Alert tone="info" title={t('title')}>
      {supportEmail ? t('bodyWithEmail', { email: supportEmail }) : t('body')}
    </Alert>
  );
}
