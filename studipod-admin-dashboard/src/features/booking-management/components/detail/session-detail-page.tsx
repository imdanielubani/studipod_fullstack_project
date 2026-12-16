'use client';

import { CalendarX2, Lock, SearchX } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { notify } from '@/components/ui/toast';
import { Facts } from '@/features/user-management/components/profile/profile-ui';
import { isApiError } from '@/services/http/api-error';

import type { AdminSessionDetail } from '../../api/contract';
import { useCancelSession, useSession } from '../../api/queries';
import {
  KIND_LABELS,
  VISIBILITY_DETAILS,
  VISIBILITY_LABELS,
  formatDateTime,
  formatMinutes,
  formatSlot,
} from '../../lib/format';
import { useBookingsPermissions } from '../../lib/permissions';
import {
  BOOKINGS_CRUMB,
  LoadErrorState,
  NoBookingsAccess,
  STATE_BOX,
  SessionBadge,
  SettingsCard,
} from '../bookings-ui';
import { NoteDialog } from '../note-dialog';
import { FeedbackCard, hasFeedbackSection } from './detail-feedback';
import { CancellationCard, DisputeCard, PeopleCard } from './detail-people';
import { ReschedulesCard, TimelineCard } from './detail-timeline';

/** A session that can still be cancelled: waiting for an answer, coming up or live. */
export function isCancellable(session: Pick<AdminSessionDetail, 'status' | 'phase'>): boolean {
  return (
    session.status === 'proposed' || (session.status === 'confirmed' && session.phase !== 'past')
  );
}

/** Bookings › Sessions › one session: what happened, who was in it, and the fixes. */
export function SessionDetailPage({ id }: { id: string }) {
  const { canView } = useBookingsPermissions();
  const session = useSession(id);
  const crumb = { label: 'Sessions', href: '/bookings' };
  const data = session.data;

  return (
    <>
      <PageHeader
        title={data?.title ?? 'Session'}
        description={data ? `${data.subject} · ${data.exam.name}` : 'Loading the session…'}
        breadcrumb={[BOOKINGS_CRUMB, crumb, { label: data?.title ?? 'Session' }]}
        stats={
          data
            ? [
                { label: 'When (UTC)', value: formatSlot(data.startsAt, data.endsAt).day },
                { label: 'Length', value: formatMinutes(data.minutes) },
                { label: 'People', value: String(data.participants.length) },
              ]
            : undefined
        }
        showStatsOnPhone={false}
      />
      <PageContent>
        {!canView ? (
          <NoBookingsAccess />
        ) : session.isPending ? (
          <DetailSkeleton />
        ) : session.isError ? (
          isApiError(session.error) && session.error.status === 404 ? (
            <div className={STATE_BOX}>
              <EmptyState
                icon={SearchX}
                title="We couldn’t find this session"
                description="It may have been removed, or the link is wrong."
                actions={
                  <Link href="/bookings" className={buttonVariants({ variant: 'secondary' })}>
                    Back to Sessions
                  </Link>
                }
              />
            </div>
          ) : (
            <LoadErrorState
              title="We couldn’t load this session"
              error={session.error}
              onRetry={() => void session.refetch()}
              isRetrying={session.isFetching}
            />
          )
        ) : (
          <SessionDetail session={session.data} />
        )}
      </PageContent>
    </>
  );
}

function SessionDetail({ session }: { session: AdminSessionDetail }) {
  const { canManage } = useBookingsPermissions();
  const [isCancelling, setIsCancelling] = useState(false);
  const cancel = useCancelSession();
  const slot = formatSlot(session.startsAt, session.endsAt);
  const canCancel = canManage && isCancellable(session);

  const handleCancel = (note: string) =>
    cancel.mutate(
      { id: session.id, note },
      {
        onSuccess: () => {
          setIsCancelling(false);
          notify.success({
            title: 'Session cancelled',
            description: 'It shows as cancelled by StudiPod. No one gets a strike for it.',
          });
        },
        onError: () =>
          notify.error({
            title: 'We couldn’t cancel the session',
            description: 'Nothing was changed. Try again.',
          }),
      },
    );

  return (
    <div className="flex flex-col gap-5">
      {!canManage ? (
        <Alert tone="info" title="You can view this session">
          Cancelling it or clearing a strike needs the bookings.manage permission.
        </Alert>
      ) : null}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-5">
          <SettingsCard
            index={0}
            title="Overview"
            subtitle="Times are UTC."
            action={
              canCancel ? (
                <Button variant="danger" onClick={() => setIsCancelling(true)}>
                  <CalendarX2 aria-hidden className="size-4" />
                  Cancel session
                </Button>
              ) : undefined
            }
          >
            <div className="flex flex-wrap items-center gap-2">
              <SessionBadge session={session} />
              <span className="text-body-sm text-fg-secondary">
                {KIND_LABELS[session.kind]} · {VISIBILITY_LABELS[session.visibility]}
              </span>
            </div>
            <Facts
              rows={[
                { label: 'Day', value: slot.day },
                { label: 'Time', value: slot.time },
                { label: 'Length', value: formatMinutes(session.minutes) },
                { label: 'Exam', value: session.exam.name },
                { label: 'Subject', value: session.subject },
                { label: 'Who can join', value: VISIBILITY_DETAILS[session.visibility] },
                { label: 'Created', value: formatDateTime(session.createdAt) },
                ...(session.expiresAt && session.status === 'proposed'
                  ? [{ label: 'Request expires', value: formatDateTime(session.expiresAt) }]
                  : []),
                ...(session.pendingTime
                  ? [
                      {
                        label: 'New time proposed',
                        value: `${formatSlot(session.pendingTime.startsAt, session.pendingTime.endsAt).day}, ${formatSlot(session.pendingTime.startsAt, session.pendingTime.endsAt).time} by ${session.pendingTime.proposedBy.fullName}`,
                      },
                    ]
                  : []),
              ]}
            />
            <p className="flex items-center gap-1.5 text-caption text-fg-secondary">
              <Lock aria-hidden className="size-3.5 shrink-0" />
              Messages between candidates stay private and aren’t shown here.
            </p>
          </SettingsCard>
          {hasFeedbackSection(session) ? <FeedbackCard session={session} index={1} /> : null}
          <TimelineCard timeline={session.timeline} index={2} />
          {session.reschedules.length > 0 ? (
            <ReschedulesCard reschedules={session.reschedules} index={3} />
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <PeopleCard session={session} index={1} />
          {session.cancellation ? <CancellationCard session={session} index={2} /> : null}
          {session.dispute ? <DisputeCard dispute={session.dispute} index={3} /> : null}
        </div>
      </div>

      {isCancelling ? (
        <NoteDialog
          icon={CalendarX2}
          tone="danger"
          title={`Cancel ${session.title}?`}
          description="The session shows as cancelled by StudiPod for everyone in it. It doesn’t count against anyone’s reliability, and it can’t be undone."
          confirmLabel="Cancel session"
          pendingLabel="Cancelling…"
          isPending={cancel.isPending}
          onConfirm={handleCancel}
          onClose={() => setIsCancelling(false)}
        />
      ) : null}
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]" aria-busy>
      <p role="status" className="sr-only">
        Loading the session…
      </p>
      <div className="flex flex-col gap-5">
        {[0, 1].map((key) => (
          <div
            key={key}
            className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 shadow-elevation-sm"
          >
            <Skeleton className="h-5 w-40" />
            {[0, 1, 2, 3, 4].map((row) => (
              <Skeleton key={row} className="h-4 w-full" />
            ))}
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 shadow-elevation-sm">
        <Skeleton className="h-5 w-32" />
        {[0, 1, 2].map((row) => (
          <Skeleton key={row} className="h-12 w-full" />
        ))}
      </div>
    </div>
  );
}
