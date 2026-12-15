import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ConfirmEmail } from '@/features/settings/components/confirm-email';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Settings.ConfirmEmail');
  // The link's token is in the address, so the page is never indexed.
  return { title: t('metaTitle'), robots: { index: false, follow: false } };
}

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Opened from the change-email link: `/confirm-email?token=…`. */
export default async function Page({ searchParams }: PageProps) {
  const { token } = await searchParams;
  return <ConfirmEmail token={typeof token === 'string' && token ? token : null} />;
}
