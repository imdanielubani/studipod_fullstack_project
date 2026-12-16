'use client';

import { CalendarDays, CloudOff } from 'lucide-react';
import Link from 'next/link';

import { EmptyState } from '@/components/shared/empty-state';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Facts, ProfileCard } from '@/features/user-management/components/profile/profile-ui';

import type { UserSessions } from '../api/contract';
import { useUserSessions } from '../api/queries';
import {
  averageRatingLine,
  formatCount,
  formatDay,
  formatMinutes,
  formatPractised,
  formatSlot,
  referenceOf,
} from '../lib/format';
import { STATE_BOX, SessionBadge, sessionHref } from './bookings-ui';

/** Users › profile › Sessions: their record, any restriction and recent sessions (read only). */
export function UserSessionsTab({ userId }: { userId: string }) {
  const sessions = useUserSessions(userId);

  if (sessions.isPending) return <SessionsTabSkeleton />;
  if (sessions.isError) {
    const reference = referenceOf(sessions.error);
    return (
      <div className={STATE_BOX}>
        <EmptyState
          icon={CloudOff}
          tone="danger"
          title="We couldn’t load their sessions"
          description={
            reference
              ? `Try again. If it keeps happening, quote reference ${reference}.`
              : 'Try again. If it keeps happening, check your connection.'
          }
          actions={
            <Button
              variant="secondary"
              onClick={() => void sessions.refetch()}
              isLoading={sessions.isFetching}
              loadingLabel="Trying again…"
            >
              Try again
            </Button>
          }
        />
      </div>
    );
  }
  return <SessionsDetails data={sessions.data} />;
}

function SessionsDetails({ data }: { data: UserSessions }) {
  const { totals, restriction, recent } = data;
  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      {restriction ? (
        <Alert tone="warning" title={`Booking restricted until ${formatDay(restriction.until)}`}>
          {restriction.note} Set by {restriction.by.fullName}. Lift it in Bookings › Problems.
        </Alert>
      ) : null}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-6">
        <ProfileCard index={0} title="Record" subtitle="All their sessions so far.">
          <Facts
            rows={[
              { label: 'Completed', value: formatCount(totals.completed) },
              { label: 'Time practised', value: formatPractised(totals.minutesPractised) },
              { label: 'Cancelled', value: formatCount(totals.cancelled) },
              { label: 'Late cancellations', value: formatCount(totals.lateCancellations) },
              { label: 'No-shows', value: formatCount(totals.noShows) },
              {
                label: 'Strikes now',
                value: (
                  <span className={totals.strikes > 0 ? 'text-danger' : undefined}>
                    {formatCount(totals.strikes)}
                  </span>
                ),
              },
              {
                label: 'Partner ratings',
                value: averageRatingLine(totals.averageRating, totals.feedbackReceived),
              },
              { label: 'Feedback given', value: formatCount(totals.feedbackGiven) },
            ]}
          />
        </ProfileCard>
        <ProfileCard index={1} title="Recent sessions" subtitle="Newest first. Times are UTC.">
          {recent.length === 0 ? (
            <div className="flex min-h-[220px] items-center justify-center">
              <EmptyState
                icon={CalendarDays}
                title="No sessions yet"
                description="Sessions they propose or join appear here."
              />
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {recent.map((session) => {
                const slot = formatSlot(session.startsAt, session.endsAt);
                return (
                  <li
                    key={session.id}
                    className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <Link
                        href={sessionHref(session.id)}
                        className="truncate text-body-sm font-medium text-fg underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
                      >
                        {session.title}
                      </Link>
                      <p className="truncate text-caption text-fg-secondary">
                        {slot.day}, {slot.time} · {formatMinutes(session.minutes)} ·{' '}
                        {session.exam.name}
                      </p>
                    </div>
                    <div className="self-start sm:self-auto">
                      <SessionBadge session={session} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </ProfileCard>
      </div>
    </div>
  );
}

function SessionsTabSkeleton() {
  return (
    <div
      className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-6"
      aria-busy
    >
      <p role="status" className="sr-only">
        Loading their sessions…
      </p>
      {[8, 4].map((rows, key) => (
        <div
          key={key}
          className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 shadow-elevation-sm"
        >
          <Skeleton className="h-5 w-36" />
          {Array.from({ length: rows }, (_, row) => (
            <Skeleton key={row} className="h-4 w-full" />
          ))}
        </div>
      ))}
    </div>
  );
}
