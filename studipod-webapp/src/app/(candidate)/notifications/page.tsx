import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { NotificationsPage } from '@/features/notifications/components/notifications-page';
import { parseNotificationsPreview } from '@/features/notifications/lib/preview';

type NotificationsRouteProps = {
  searchParams: Promise<{ preview?: string | string[] }>;
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Notifications');
  return { title: t('title') };
}

export default async function Page({ searchParams }: NotificationsRouteProps) {
  const preview = parseNotificationsPreview((await searchParams).preview);
  return (
    <PageTransition>
      <NotificationsPage key={preview} preview={preview} />
    </PageTransition>
  );
}
