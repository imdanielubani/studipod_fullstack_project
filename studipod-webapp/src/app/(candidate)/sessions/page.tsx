import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { SessionsPage } from '@/features/sessions/components/sessions-page';
import { parseSessionsPreview, parseSessionsTab } from '@/features/sessions/lib/sample-sessions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Sessions');
  return { title: t('metaTitle') };
}

type SessionsRouteProps = {
  searchParams: Promise<{ preview?: string | string[]; tab?: string | string[] }>;
};

export default async function SessionsRoute({ searchParams }: SessionsRouteProps) {
  const { preview, tab } = await searchParams;
  const state = parseSessionsPreview(preview);
  return (
    <PageTransition>
      {/* Keyed so a navigation to another ?preview= starts afresh. */}
      <SessionsPage key={state} preview={state} initialTab={parseSessionsTab(tab)} />
    </PageTransition>
  );
}
