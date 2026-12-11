import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { GuestOnly } from '@/features/authentication/components/guest-only';
import { ForgotPasswordForm } from '@/features/authentication/components/forgot-password-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Auth.Forgot');
  return { title: t('metaTitle') };
}

export default function Page() {
  return (
    <GuestOnly>
      <ForgotPasswordForm />
    </GuestOnly>
  );
}
