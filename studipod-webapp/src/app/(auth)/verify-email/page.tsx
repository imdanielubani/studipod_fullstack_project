import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { VerifyEmailForm } from '@/features/authentication/components/verify-email-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Auth.Verify');
  return { title: t('metaTitle') };
}

export default function Page() {
  return <VerifyEmailForm />;
}
