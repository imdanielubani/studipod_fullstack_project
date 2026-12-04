import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { HomeDashboard } from '@/features/dashboard/components/home-dashboard';
import { parseHomePreview } from '@/features/dashboard/lib/sample-home';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Home');
  return { title: t('metaTitle') };
}

type HomePageProps = {
  searchParams: Promise<{ preview?: string | string[] }>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const preview = parseHomePreview((await searchParams).preview);
  return (
    <PageTransition>
      {/* Keyed so switching ?preview= starts that state fresh. */}
      <HomeDashboard key={preview} preview={preview} />
    </PageTransition>
  );
}
