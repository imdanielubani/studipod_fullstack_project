import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { GroupDetailScreen } from '@/features/groups/components/group-detail-screen';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Groups');
  return { title: t('detailMetaTitle') };
}

type GroupRouteProps = { params: Promise<{ groupId: string }> };

export default async function GroupRoute({ params }: GroupRouteProps) {
  const { groupId } = await params;
  return (
    <PageTransition>
      <GroupDetailScreen key={groupId} groupId={groupId} />
    </PageTransition>
  );
}
