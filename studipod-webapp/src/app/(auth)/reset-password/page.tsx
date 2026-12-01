import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ResetPasswordForm } from '@/features/authentication/components/reset-password-form';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Auth.Reset');
  // The reset token is in the address, so the page is never indexed.
  return { title: t('metaTitle'), robots: { index: false, follow: false } };
}

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Opened from the reset email: `/reset-password?token=…`. */
export default async function Page({ searchParams }: PageProps) {
  const { token } = await searchParams;
  return <ResetPasswordForm token={typeof token === 'string' && token ? token : null} />;
}
