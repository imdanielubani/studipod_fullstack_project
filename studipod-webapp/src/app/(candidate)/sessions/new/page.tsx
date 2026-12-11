import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { NewSessionFlow } from '@/features/sessions/components/new-session/new-session-flow';
import { PEOPLE } from '@/features/sessions/lib/sample-sessions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Sessions.newSession');
  return { title: t('metaTitle') };
}

type NewSessionPageProps = {
  searchParams: Promise<{ with?: string | string[] }>;
};

/** `?with=ifeoma` starts with that partner already invited (only known partners count). */
function parseInvitee(value: string | string[] | undefined): string | null {
  const id = Array.isArray(value) ? value[0] : value;
  return id && Object.hasOwn(PEOPLE, id) ? id : null;
}

export default async function NewSessionPage({ searchParams }: NewSessionPageProps) {
  const { with: invitee } = await searchParams;
  const inviteeId = parseInvitee(invitee);
  return (
    <PageTransition>
      <NewSessionFlow key={inviteeId ?? 'none'} inviteeId={inviteeId} />
    </PageTransition>
  );
}
