'use client';

import { Eraser, UserCheck } from 'lucide-react';
import { useState } from 'react';

import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { initialsOf } from '@/features/dashboard-overview/lib/present';
import { Facts } from '@/features/user-management/components/profile/profile-ui';

import type { AdminDispute, AdminSessionDetail, SessionParticipant } from '../../api/contract';
import { useClearLateCancellation, useReverseNoShow } from '../../api/queries';
import { CANCEL_REASON_LABELS, DISPUTE_LABELS, formatDateTime } from '../../lib/format';
import { useBookingsPermissions } from '../../lib/permissions';
import { PersonLink, SettingsCard } from '../bookings-ui';
import { NoteDialog } from '../note-dialog';

const RESPONSE_LABELS: Record<SessionParticipant['response'], string> = {
  pending: 'Hasn’t answered',
  accepted: 'Accepted',
  declined: 'Declined',
};

/** Everyone in the session, their answer and any no-show against them. */
export function PeopleCard({ session, index }: { session: AdminSessionDetail; index: number }) {
  const { canManage } = useBookingsPermissions();
  const [reversing, setReversing] = useState<SessionParticipant | null>(null);
  const reverse = useReverseNoShow();

  const handleReverse = (note: string) => {
    if (!reversing) return;
    reverse.mutate(
      { id: session.id, userId: reversing.id, note },
      {
        onSuccess: () => {
          notify.success({
            title: 'No-show reversed',
            description: `${reversing.fullName} no longer has a strike for this session.`,
          });
          setReversing(null);
        },
        onError: () =>
          notify.error({
            title: 'We couldn’t reverse the no-show',
            description: 'Nothing was changed. Try again.',
          }),
      },
    );
  };

  return (
    <SettingsCard
      index={index}
      title="People"
      subtitle={`${session.participants.length} in this session`}
    >
      <ul className="flex flex-col divide-y divide-line">
        {session.participants.map((participant) => {
          const hasNoShow = participant.noShowAt !== null;
          const isReversed = participant.noShowReversedAt !== null;
          return (
            <li key={participant.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
              <div className="flex items-center gap-3">
                <Avatar
                  initials={initialsOf(participant.fullName)}
                  photoUrl={participant.avatarUrl}
                />
                <div className="flex min-w-0 flex-1 flex-col">
                  <PersonLink
                    id={participant.id}
                    fullName={participant.fullName}
                    className="text-body-sm"
                  />
                  <span className="truncate text-caption text-fg-secondary">
                    {participant.role === 'organiser' ? 'Organiser' : 'Invited'} ·{' '}
                    {RESPONSE_LABELS[participant.response]}
                  </span>
                </div>
                {hasNoShow ? (
                  <Badge tone={isReversed ? 'neutral' : 'danger'} showDot>
                    {isReversed ? 'No-show reversed' : 'No-show'}
                  </Badge>
                ) : null}
              </div>
              {hasNoShow ? (
                <div className="ml-11 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-canvas px-3 py-2">
                  <p className="min-w-0 text-caption text-fg-secondary">
                    Marked {formatDateTime(participant.noShowAt ?? '')}
                    {participant.noShowMarkedBy ? ` by ${participant.noShowMarkedBy.fullName}` : ''}
                    {isReversed
                      ? `, reversed ${formatDateTime(participant.noShowReversedAt ?? '')}`
                      : ''}
                  </p>
                  {canManage && !isReversed ? (
                    <Button
                      variant="secondary"
                      className="h-8 px-3 text-body-sm"
                      onClick={() => setReversing(participant)}
                    >
                      <UserCheck aria-hidden className="size-4" />
                      Reverse no-show
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      {reversing ? (
        <NoteDialog
          icon={UserCheck}
          title={`Reverse ${reversing.fullName}’s no-show?`}
          description="Their strike for this session is removed and their attendance record is corrected. Do this when the no-show was marked unfairly."
          confirmLabel="Reverse no-show"
          pendingLabel="Reversing…"
          isPending={reverse.isPending}
          onConfirm={handleReverse}
          onClose={() => setReversing(null)}
        />
      ) : null}
    </SettingsCard>
  );
}

/** Who cancelled, why (the category only) and whether it counted as late. */
export function CancellationCard({
  session,
  index,
}: {
  session: AdminSessionDetail;
  index: number;
}) {
  const { canManage } = useBookingsPermissions();
  const [isClearing, setIsClearing] = useState(false);
  const clear = useClearLateCancellation();
  const cancellation = session.cancellation;
  if (!cancellation) return null;
  const who = cancellation.byAdmin?.fullName ?? cancellation.by?.fullName ?? 'StudiPod';
  const canClear = canManage && cancellation.isLate && !cancellation.lateCleared && cancellation.by;

  const handleClear = (note: string) => {
    if (!cancellation.by) return;
    clear.mutate(
      { id: session.id, userId: cancellation.by.id, note },
      {
        onSuccess: () => {
          notify.success({
            title: 'Late cancellation cleared',
            description: `${cancellation.by?.fullName ?? 'The candidate'} no longer has a strike for it.`,
          });
          setIsClearing(false);
        },
        onError: () =>
          notify.error({
            title: 'We couldn’t clear the late cancellation',
            description: 'Nothing was changed. Try again.',
          }),
      },
    );
  };

  return (
    <SettingsCard
      index={index}
      title="Cancellation"
      subtitle="The reason they chose. Their message to the other people stays private."
    >
      <Facts
        rows={[
          {
            label: 'Cancelled by',
            value: cancellation.by ? (
              <PersonLink id={cancellation.by.id} fullName={cancellation.by.fullName} />
            ) : (
              who
            ),
          },
          { label: 'Reason', value: CANCEL_REASON_LABELS[cancellation.reason] },
          { label: 'When', value: formatDateTime(cancellation.at) },
          {
            label: 'Late',
            value: !cancellation.isLate ? (
              'No'
            ) : cancellation.lateCleared ? (
              <Badge tone="neutral">Late, cleared</Badge>
            ) : (
              <Badge tone="warning" showDot>
                Late, counts as a strike
              </Badge>
            ),
          },
        ]}
      />
      {canClear ? (
        <Button variant="secondary" onClick={() => setIsClearing(true)} className="self-start">
          <Eraser aria-hidden className="size-4" />
          Clear late cancellation
        </Button>
      ) : null}

      {isClearing ? (
        <NoteDialog
          icon={Eraser}
          title="Clear this late cancellation?"
          description={`${cancellation.by?.fullName ?? 'The candidate'} keeps the cancellation on their record, but it no longer counts as a strike.`}
          confirmLabel="Clear late cancellation"
          pendingLabel="Clearing…"
          isPending={clear.isPending}
          onConfirm={handleClear}
          onClose={() => setIsClearing(false)}
        />
      ) : null}
    </SettingsCard>
  );
}

/** A candidate's dispute about a no-show marked against them. */
export function DisputeCard({ dispute, index }: { dispute: AdminDispute; index: number }) {
  const badge = DISPUTE_LABELS[dispute.status];
  return (
    <SettingsCard
      index={index}
      title="Dispute"
      subtitle="Resolve open disputes in Bookings › Problems."
      action={
        <Badge tone={badge.tone} showDot>
          {badge.label}
        </Badge>
      }
    >
      <Facts
        rows={[
          {
            label: 'Raised by',
            value: <PersonLink id={dispute.candidate.id} fullName={dispute.candidate.fullName} />,
          },
          { label: 'Raised', value: formatDateTime(dispute.createdAt) },
          ...(dispute.resolvedAt
            ? [
                {
                  label: 'Resolved',
                  value: `${formatDateTime(dispute.resolvedAt)}${dispute.resolvedBy ? ` by ${dispute.resolvedBy.fullName}` : ''}`,
                },
              ]
            : []),
        ]}
      />
      <Quote label="What they told us" text={dispute.message} empty="They didn’t add a message." />
      {dispute.note ? <Quote label="Resolution note" text={dispute.note} /> : null}
    </SettingsCard>
  );
}

export function Quote({
  label,
  text,
  empty,
}: {
  label: string;
  text: string | null;
  empty?: string;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-canvas px-3.5 py-3">
      <p className="text-caption font-medium text-fg-secondary">{label}</p>
      <p className="text-body-sm break-words whitespace-pre-line text-fg">
        {text?.trim() ? text : <span className="text-fg-tertiary">{empty}</span>}
      </p>
    </div>
  );
}
