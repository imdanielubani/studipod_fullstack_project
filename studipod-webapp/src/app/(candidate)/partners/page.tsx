import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { FindPartners } from '@/features/matching/components/find-partners';
import { parsePreview, parseTab } from '@/features/matching/lib/sample-partners';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Partners');
  return { title: t('metaTitle') };
}

type PartnersPageProps = {
  searchParams: Promise<{ preview?: string | string[]; tab?: string | string[] }>;
};

export default async function PartnersPage({ searchParams }: PartnersPageProps) {
  const { preview, tab } = await searchParams;
  // `?preview=` picks a design state in development mock mode (see mock-partners-api.ts).
  const state = parsePreview(preview);
  const initialTab = parseTab(tab);
  return (
    <PageTransition>
      {/* Keyed so a navigation to another ?preview= or ?tab= starts afresh. */}
      <FindPartners key={`${state}-${initialTab}`} initialTab={initialTab} />
    </PageTransition>
  );
}
