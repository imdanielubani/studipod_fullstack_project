import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { NotificationsPage } from '@/features/app-shell/components/shell-pages';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Shell.Notifications');
  return { title: t('title') };
}

export default function Page() {
  return (
    <PageTransition>
      <NotificationsPage />
    </PageTransition>
  );
}
