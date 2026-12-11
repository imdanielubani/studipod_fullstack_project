import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { SessionGate } from '@/features/authentication/components/session-gate';
import { VerifyEmailForm } from '@/features/authentication/components/verify-email-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Auth.Verify');
  return { title: t('metaTitle'), robots: { index: false, follow: false } };
}

export default function Page() {
  return (
    <SessionGate>
      <VerifyEmailForm />
    </SessionGate>
  );
}
