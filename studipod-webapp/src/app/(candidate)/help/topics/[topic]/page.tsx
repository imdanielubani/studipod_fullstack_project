import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { HelpTopicView } from '@/features/settings/components/help/help-views';
import { HELP_SLUG } from '@/features/help/lib/help-format';

type TopicPageProps = { params: Promise<{ topic: string }> };

// Topics are edited in the admin console, so the page reads its title in the browser.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Help');
  return { title: t('metaTitle') };
}

export default async function TopicPage({ params }: TopicPageProps) {
  const { topic } = await params;
  if (!HELP_SLUG.test(topic)) notFound();
  return (
    <PageTransition>
      <HelpTopicView topicKey={topic} />
    </PageTransition>
  );
}
