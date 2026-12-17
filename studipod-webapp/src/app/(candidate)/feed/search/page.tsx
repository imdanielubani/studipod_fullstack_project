import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { parseSearchTab } from '@/features/feed/components/people/people-logic';
import { FeedSearch } from '@/features/feed/components/people/search-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Feed.Search');
  return { title: t('metaTitle') };
}

type SearchPageProps = {
  searchParams: Promise<{ q?: string | string[]; tab?: string | string[] }>;
};

/** Feed search: `?q=` starts with a search, `?tab=people|posts` on a results tab. */
export default async function SearchPage({ searchParams }: SearchPageProps) {
  const params = await searchParams;
  const query = (Array.isArray(params.q) ? params.q[0] : params.q) ?? '';
  return (
    <PageTransition>
      <FeedSearch initialQuery={query} initialTab={parseSearchTab(params.tab)} />
    </PageTransition>
  );
}
