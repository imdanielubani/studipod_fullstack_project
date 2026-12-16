import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { FeedbackScreen } from '@/features/feedback/components/feedback-screen';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Feedback');
  return { title: t('metaTitle') };
}

type FeedbackRouteProps = { params: Promise<{ sessionId: string }> };

/** Rate your session: the link in the "Rate your session" notification and History's Rate. */
export default async function FeedbackRoute({ params }: FeedbackRouteProps) {
  const { sessionId } = await params;
  return (
    <PageTransition>
      <FeedbackScreen key={sessionId} sessionId={sessionId} />
    </PageTransition>
  );
}
