import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { parseReelsPreview, tabForLink } from '@/features/feed/components/reels/reel-data';
import { ReelsPage } from '@/features/feed/components/reels/reels-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Feed.Reels');
  return { title: t('metaTitle') };
}

type ReelsRouteProps = {
  searchParams: Promise<{
    tab?: string | string[];
    preview?: string | string[];
    reel?: string | string[];
    comment?: string | string[];
  }>;
};

/**
 * The Reels page: `?tab=partners` for partners' reels; `?reel=` (copied links) starts at that
 * reel, in whichever list has it; with `&comment=` (notifications) its comments open there.
 */
export default async function ReelsRoute({ searchParams }: ReelsRouteProps) {
  const params = await searchParams;
  const preview = parseReelsPreview(params.preview);
  const startReelId = typeof params.reel === 'string' ? params.reel : undefined;
  const focusCommentId =
    startReelId && typeof params.comment === 'string' ? params.comment : undefined;
  const tab = preview === 'partnersEmpty' ? 'partners' : tabForLink(params.tab, startReelId);
  return (
    // Keyed so switching tabs or ?preview= starts that list fresh.
    <ReelsPage
      key={`${tab}-${preview}`}
      tab={tab}
      preview={preview}
      startReelId={startReelId}
      focusCommentId={focusCommentId}
    />
  );
}
