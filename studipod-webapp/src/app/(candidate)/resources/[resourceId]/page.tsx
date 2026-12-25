import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { ResourceDetailScreen } from '@/features/resources/components/resource-detail-screen';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Resources');
  return { title: t('detailMetaTitle') };
}

type ResourceRouteProps = { params: Promise<{ resourceId: string }> };

export default async function ResourceRoute({ params }: ResourceRouteProps) {
  const { resourceId } = await params;
  return (
    <PageTransition>
      <ResourceDetailScreen key={resourceId} resourceId={resourceId} />
    </PageTransition>
  );
}
