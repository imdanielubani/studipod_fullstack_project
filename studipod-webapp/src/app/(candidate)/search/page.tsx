import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { SearchPage } from '@/features/app-shell/components/shell-pages';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Shell.Search');
  return { title: t('dialogLabel') };
}

export default function Page() {
  return (
    <PageTransition>
      <SearchPage />
    </PageTransition>
  );
}
