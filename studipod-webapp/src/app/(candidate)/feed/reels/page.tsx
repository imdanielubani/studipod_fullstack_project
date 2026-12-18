import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { ReelsRoute } from '@/features/feed/components/feed-routes';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Feed.Reels');
  return { title: t('metaTitle') };
}

/**
 * The Reels page: `?tab=partners` for partners' reels; `?reel=` (copied links) starts at that
 * reel, in whichever list has it; with `&comment=` (notifications) its comments open there.
 */
export default function ReelsPage() {
  return (
    <Suspense>
      <ReelsRoute />
    </Suspense>
  );
}
