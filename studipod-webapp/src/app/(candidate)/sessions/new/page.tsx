import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { NewSessionFlow } from '@/features/sessions/components/new-session/new-session-flow';
import { startingTimeOf } from '@/features/sessions/components/new-session/new-session-data';
import { sessionsSource } from '@/features/sessions/api';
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
    type?: string | string[];
  }>;
};

/** A partner id from the API (a uuid) or the sample's ("ifeoma"). */
const PARTNER_ID = /^[A-Za-z0-9-]{1,64}$/;

/**
 * `?with=ifeoma` starts with that partner already invited. The sample only knows its own
 * partners; with the API, an unknown id simply isn't shown once your partners load.
 */
function parseInvitee(value: string | string[] | undefined): string | null {
  const id = Array.isArray(value) ? value[0] : value;
  if (!id) return null;
  if (sessionsSource() === 'sample') return Object.hasOwn(PEOPLE, id) ? id : null;
  return PARTNER_ID.test(id) ? id : null;
}

function first(value: string | string[] | undefined): string | null {
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

/** `?date=2026-12-14&start=19:00` (a free slot in Calendar) starts on that day and time. */
export default async function NewSessionPage({ searchParams }: NewSessionPageProps) {
  const { with: invitee, date, start, type } = await searchParams;
  // `?type=now` (Practise now from Sessions) starts on an instant session.
  const sessionType = first(type) === 'now' ? 'now' : 'scheduled';
  const inviteeId = parseInvitee(invitee);
  const startingTime = startingTimeOf(first(date), first(start));
  return (
    <PageTransition>
      <NewSessionFlow
        key={`${inviteeId ?? 'none'}-${startingTime.date ?? ''}-${startingTime.start ?? ''}-${sessionType}`}
        inviteeId={inviteeId}
        startingTime={startingTime}
        sessionType={sessionType}
      />
    </PageTransition>
  );
}
