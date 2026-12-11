import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { SessionDetailScreen } from '@/features/sessions/components/session-detail-screen';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Sessions');
  return { title: t('detail.phoneTitle') };
}

type SessionRouteProps = { params: Promise<{ sessionId: string }> };

export default async function SessionRoute({ params }: SessionRouteProps) {
  const { sessionId } = await params;
  return (
    <PageTransition>
      <SessionDetailScreen key={sessionId} sessionId={sessionId} />
    </PageTransition>
  );
}
