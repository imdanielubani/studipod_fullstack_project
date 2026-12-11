import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { GuestOnly } from '@/features/authentication/components/guest-only';
import { SignUpForm } from '@/features/authentication/components/sign-up-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Auth.SignUp');
  return { title: t('metaTitle') };
}

export default function Page() {
  return (
    <GuestOnly>
      <SignUpForm />
    </GuestOnly>
  );
}
