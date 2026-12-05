import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { HelpTopicView } from '@/features/settings/components/help/help-views';
import { isHelpTopic } from '@/features/settings/lib/help-articles';

type TopicPageProps = { params: Promise<{ topic: string }> };

export async function generateMetadata({ params }: TopicPageProps): Promise<Metadata> {
  const { topic } = await params;
  if (!isHelpTopic(topic)) return {};
  const t = await getTranslations('Help.topics');
  return { title: t(topic) };
}

export default async function TopicPage({ params }: TopicPageProps) {
  const { topic } = await params;
  if (!isHelpTopic(topic)) notFound();
  return (
    <PageTransition>
      <HelpTopicView topic={topic} />
    </PageTransition>
  );
}
