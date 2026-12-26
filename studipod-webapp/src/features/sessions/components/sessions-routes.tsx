'use client';

import { useRouteSearchParams } from '@/hooks/use-route-search-params';

import { parseSessionsTab } from '../lib/session-model';
import { startingTimeOf } from './new-session/new-session-data';
import { NewSessionFlow } from './new-session/new-session-flow';
import { SessionsPage } from './sessions-page';

/** `/sessions?tab=`, read in the browser so the page is static. */
export function SessionsRoute() {
  const { tab } = useRouteSearchParams();
  return <SessionsPage initialTab={parseSessionsTab(tab)} />;
}

/** A partner id from the API (a uuid). */
const PARTNER_ID = /^[A-Za-z0-9-]{1,64}$/;

/**
 * `?with=<partner id>` starts with that partner already invited; an unknown id simply isn't
 * shown once your partners load.
 */
function parseInvitee(value: string | string[] | undefined): string | null {
  const id = Array.isArray(value) ? value[0] : value;
  if (!id) return null;
  return PARTNER_ID.test(id) ? id : null;
}

function first(value: string | string[] | undefined): string | null {
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

/**
 * `/sessions/new`: `?date=2026-12-14&start=19:00` (a free slot in Calendar) starts on that
 * day and time; `?type=now` (Practise now from Sessions) starts on an instant session.
 */
export function NewSessionRoute() {
  const { with: invitee, date, start, type } = useRouteSearchParams();
  const sessionType = first(type) === 'now' ? 'now' : 'scheduled';
  const inviteeId = parseInvitee(invitee);
  const startingTime = startingTimeOf(first(date), first(start));
  return (
    <NewSessionFlow
      key={`${inviteeId ?? 'none'}-${startingTime.date ?? ''}-${startingTime.start ?? ''}-${sessionType}`}
      inviteeId={inviteeId}
      startingTime={startingTime}
      sessionType={sessionType}
    />
  );
}
