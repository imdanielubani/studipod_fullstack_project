import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { FeedHome } from '@/features/feed/components/home/feed-home';
import { parseFeedPreview } from '@/features/feed/components/home/feed-preview';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Feed');
  return { title: t('metaTitle') };
}

type FeedPageProps = {
  searchParams: Promise<{ preview?: string | string[] }>;
};

/** `/feed` (design 20B · Feed): the Feed home; `?preview=` shows a state from the design. */
export default async function FeedPage({ searchParams }: FeedPageProps) {
  const preview = parseFeedPreview((await searchParams).preview);
  return (
    <PageTransition>
      {/* Keyed so switching ?preview= starts that state fresh. */}
      <FeedHome key={preview} preview={preview} />
    </PageTransition>
  );
}
