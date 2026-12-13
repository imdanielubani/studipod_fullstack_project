import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { GroupsPage } from '@/features/groups/components/groups-page';
import { parseGroupsTab } from '@/features/groups/lib/groups-tab';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Groups');
  return { title: t('metaTitle') };
}

type GroupsRouteProps = { searchParams: Promise<{ tab?: string | string[] }> };

export default async function GroupsRoute({ searchParams }: GroupsRouteProps) {
  const { tab } = await searchParams;
  const initialTab = parseGroupsTab(tab);
  return (
    <PageTransition>
      {/* Keyed so a navigation to another ?tab= (a notification) starts on that tab. */}
      <GroupsPage key={initialTab} initialTab={initialTab} />
    </PageTransition>
  );
}
