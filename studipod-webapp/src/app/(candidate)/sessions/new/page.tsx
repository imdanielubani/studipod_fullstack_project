import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { NewSessionFlow } from '@/features/sessions/components/new-session/new-session-flow';
import { startingTimeOf } from '@/features/sessions/components/new-session/new-session-data';
import { PEOPLE } from '@/features/sessions/lib/sample-sessions';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Sessions.newSession');
  return { title: t('metaTitle') };
}

type NewSessionPageProps = {
  searchParams: Promise<{
    with?: string | string[];
    date?: string | string[];
    start?: string | string[];
  }>;
};

/** `?with=ifeoma` starts with that partner already invited (only known partners count). */
function parseInvitee(value: string | string[] | undefined): string | null {
  const id = Array.isArray(value) ? value[0] : value;
  return id && Object.hasOwn(PEOPLE, id) ? id : null;
}

function first(value: string | string[] | undefined): string | null {
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

/** `?date=2026-12-14&start=19:00` (a free slot in Calendar) starts on that day and time. */
export default async function NewSessionPage({ searchParams }: NewSessionPageProps) {
  const { with: invitee, date, start } = await searchParams;
  const inviteeId = parseInvitee(invitee);
  const startingTime = startingTimeOf(first(date), first(start));
  return (
    <PageTransition>
      <NewSessionFlow
        key={`${inviteeId ?? 'none'}-${startingTime.date ?? ''}-${startingTime.start ?? ''}`}
        inviteeId={inviteeId}
        startingTime={startingTime}
      />
    </PageTransition>
  );
}
