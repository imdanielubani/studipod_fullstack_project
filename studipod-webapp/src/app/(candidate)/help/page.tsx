import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { HelpHome } from '@/features/settings/components/help/help-views';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Help');
  return { title: t('metaTitle') };
}

type HelpPageProps = { searchParams: Promise<{ q?: string | string[] }> };

export default async function HelpPage({ searchParams }: HelpPageProps) {
  const { q } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q)?.trim().slice(0, 100) ?? '';
  return (
    <PageTransition>
      <HelpHome query={query} />
    </PageTransition>
  );
}
