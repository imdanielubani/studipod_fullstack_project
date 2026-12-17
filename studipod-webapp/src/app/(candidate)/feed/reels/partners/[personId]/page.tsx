import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PartnerReelsViewer } from '@/features/feed/components/reels/partner-reels-viewer';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Feed.PartnerReels');
  return { title: t('metaTitle') };
}

type PartnerReelsRouteProps = { params: Promise<{ personId: string }> };

/** A partner's reels full screen, starting with this person (from the Feed's reels row). */
export default async function PartnerReelsRoute({ params }: PartnerReelsRouteProps) {
  const { personId } = await params;
  return <PartnerReelsViewer key={personId} personId={decodeURIComponent(personId)} />;
}
