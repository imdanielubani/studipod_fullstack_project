'use client';

import { Scale, ShieldCheck, UserX } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { EmptyState, SECTION_STATE_HEIGHT } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { notify } from '@/components/ui/toast';
import { SegmentedTabs } from '@/features/examination-management/components/shared/controls';
import { Pagination } from '@/features/examination-management/components/shared/data-list';
import { cn } from '@/lib/utils';

import { PROBLEMS_PAGE_SIZE, type AdminDispute, type DisputeOutcome } from '../../api/contract';
import { useDisputes, useResolveDispute } from '../../api/queries';
import { DISPUTE_LABELS, formatCount, formatDateTime } from '../../lib/format';
import { useBookingsPermissions } from '../../lib/permissions';
import { LoadErrorState, PersonLink, SettingsCard, enter, sessionHref } from '../bookings-ui';
import { Quote } from '../detail/detail-people';
import { NoteDialog } from '../note-dialog';

type View = 'open' | 'resolved';

/** No-shows candidates say were marked unfairly: keep them or reverse them, with a note. */
export function DisputesPanel({ index }: { index: number }) {
  const [view, setView] = useState<View>('open');
  const [page, setPage] = useState(1);
  const disputes = useDisputes({ status: view, page });
  const data = disputes.data;
  const pageCount = data ? Math.max(1, Math.ceil(data.total / PROBLEMS_PAGE_SIZE)) : 1;

  return (
    <SettingsCard
      index={index}
      title="No-show disputes"
      subtitle="A candidate marked as a no-show can tell us it was unfair within 7 days. Their message is addressed to StudiPod."
    >
      <SegmentedTabs
        label="Disputes"
        tabs={[
          { key: 'open', label: 'Open', count: data?.openCount },
          { key: 'resolved', label: 'Resolved' },
        ]}
        value={view}
        onChange={(next) => {
          setView(next);
          setPage(1);
        }}
      />
      {disputes.isPending ? (
        <DisputesSkeleton />
      ) : disputes.isError ? (
        <LoadErrorState
          title="We couldn’t load the disputes"
          error={disputes.error}
          onRetry={() => void disputes.refetch()}
          isRetrying={disputes.isFetching}
          placement="section"
        />
      ) : disputes.data.items.length === 0 ? (
        <div
          className={cn(
            'flex items-center justify-center rounded-lg border border-dashed border-line-strong px-5 py-12',
            SECTION_STATE_HEIGHT,
          )}
        >
          <EmptyState
            icon={ShieldCheck}
            tone="brand"
            title={view === 'open' ? 'No open disputes' : 'No resolved disputes yet'}
            description={
              view === 'open'
                ? 'When a candidate disputes a no-show, it waits here for a decision.'
                : 'Disputes you keep or reverse are listed here with the note you left.'
            }
          />
        </div>
      ) : (
        <>
          <ul
            className="flex flex-col gap-3 transition-opacity data-[updating=true]:opacity-60"
            data-updating={disputes.isPlaceholderData}
            aria-label={view === 'open' ? 'Open disputes' : 'Resolved disputes'}
          >
            {disputes.data.items.map((dispute, position) => (
              <DisputeItem key={dispute.id} dispute={dispute} index={position} />
            ))}
          </ul>
          {disputes.data.total > PROBLEMS_PAGE_SIZE ? (
            <Pagination
              page={page}
              pageCount={pageCount}
              onChange={setPage}
              summary={`${formatCount(disputes.data.total)} disputes`}
            />
          ) : null}
        </>
      )}
    </SettingsCard>
  );
}

function DisputeItem({ dispute, index }: { dispute: AdminDispute; index: number }) {
  const { canManage } = useBookingsPermissions();
  const [outcome, setOutcome] = useState<DisputeOutcome | null>(null);
  const resolve = useResolveDispute();
  const motion = enter(index);
  const badge = DISPUTE_LABELS[dispute.status];

  const handleResolve = (note: string) => {
    if (!outcome) return;
    resolve.mutate(
      { id: dispute.id, input: { outcome, note } },
      {
        onSuccess: () => {
          notify.success({
            title: outcome === 'reversed' ? 'No-show reversed' : 'No-show kept',
            description:
              outcome === 'reversed'
                ? `${dispute.candidate.fullName} no longer has a strike for this session.`
                : `${dispute.candidate.fullName}’s strike stays on their record.`,
          });
          setOutcome(null);
        },
        onError: () =>
          notify.error({
            title: 'We couldn’t resolve the dispute',
            description: 'Nothing was changed. Try again.',
          }),
      },
    );
  };

  return (
    <li
      className={`flex flex-col gap-3 rounded-lg border border-line p-4 ${motion.className}`}
      style={motion.style}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <Link
            href={sessionHref(dispute.session.id)}
            className="text-body-md font-medium text-fg underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {dispute.session.title}
          </Link>
          <p className="text-caption text-fg-secondary">
            Session on {formatDateTime(dispute.session.startsAt)} UTC
          </p>
        </div>
        <Badge tone={badge.tone} showDot>
          {badge.label}
        </Badge>
      </div>
      <p className="text-body-sm text-fg">
        <PersonLink id={dispute.candidate.id} fullName={dispute.candidate.fullName} /> disputes a
        no-show marked by{' '}
        {dispute.markedBy ? (
          <PersonLink id={dispute.markedBy.id} fullName={dispute.markedBy.fullName} />
        ) : (
          'another candidate'
        )}
        . Raised {formatDateTime(dispute.createdAt)}.
      </p>
      <Quote label="What they told us" text={dispute.message} empty="They didn’t add a message." />
      {dispute.status !== 'open' ? (
        <Quote
          label={`Resolved ${dispute.resolvedAt ? formatDateTime(dispute.resolvedAt) : ''}${dispute.resolvedBy ? ` by ${dispute.resolvedBy.fullName}` : ''}`}
          text={dispute.note}
          empty="No note."
        />
      ) : canManage ? (
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => setOutcome('upheld')}>
            <UserX aria-hidden className="size-4" />
            Keep no-show
          </Button>
          <Button onClick={() => setOutcome('reversed')}>
            <Scale aria-hidden className="size-4" />
            Reverse no-show
          </Button>
        </div>
      ) : null}

      {outcome ? (
        <NoteDialog
          icon={outcome === 'reversed' ? Scale : UserX}
          tone={outcome === 'reversed' ? 'brand' : 'neutral'}
          title={
            outcome === 'reversed'
              ? `Reverse ${dispute.candidate.fullName}’s no-show?`
              : `Keep ${dispute.candidate.fullName}’s no-show?`
          }
          description={
            outcome === 'reversed'
              ? 'The strike is removed and their attendance record is corrected.'
              : 'The strike stays on their record.'
          }
          noteLabel="Reason for your decision"
          confirmLabel={outcome === 'reversed' ? 'Reverse no-show' : 'Keep no-show'}
          pendingLabel="Saving…"
          isPending={resolve.isPending}
          onConfirm={handleResolve}
          onClose={() => setOutcome(null)}
        />
      ) : null}
    </li>
  );
}

function DisputesSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy>
      <p role="status" className="sr-only">
        Loading disputes…
      </p>
      {[0, 1].map((key) => (
        <div key={key} className="flex flex-col gap-3 rounded-lg border border-line p-4">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-3 w-72 max-w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ))}
    </div>
  );
}
