import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PublicAppeal } from '@/features/moderation/components/public-appeal';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Moderation.Public');
  // The appeal token is in the address, so the page is never indexed.
  return { title: t('metaTitle'), robots: { index: false, follow: false } };
}

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Opened from a decision email: `/appeal?token=…`. Works without logging in. */
export default async function Page({ searchParams }: PageProps) {
  const { token } = await searchParams;
  return <PublicAppeal token={typeof token === 'string' && token ? token : null} />;
}
