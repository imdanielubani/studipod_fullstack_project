'use client';

import {
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  CalendarX2,
  CircleCheck,
  Flag,
  Hourglass,
  Scale,
  ShieldCheck,
  Undo2,
  UserX,
  type LucideIcon,
} from 'lucide-react';

import { Badge, type BadgeTone } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

import type { AdminSessionDetail, TimelineEntry, TimelineKind } from '../../api/contract';
import { formatDateTime, formatSlot, timelineText } from '../../lib/format';
import { SettingsCard } from '../bookings-ui';

const KIND_STYLE: Record<TimelineKind, { icon: LucideIcon; tone: string }> = {
  proposed: { icon: CalendarPlus, tone: 'bg-brand-soft text-icon-brand' },
  confirmed: { icon: CalendarCheck, tone: 'bg-success-bg text-icon-success' },
  newTimeProposed: { icon: CalendarClock, tone: 'bg-warning-bg text-icon-warning' },
  newTimeAccepted: { icon: CalendarCheck, tone: 'bg-success-bg text-icon-success' },
  declined: { icon: CalendarX2, tone: 'bg-subtle text-icon-strong' },
  withdrawn: { icon: Undo2, tone: 'bg-subtle text-icon-strong' },
  cancelled: { icon: CalendarX2, tone: 'bg-subtle text-icon-strong' },
  expired: { icon: Hourglass, tone: 'bg-subtle text-icon-strong' },
  completed: { icon: CircleCheck, tone: 'bg-success-bg text-icon-success' },
  noShow: { icon: UserX, tone: 'bg-danger-bg text-icon-danger' },
  noShowReversed: { icon: ShieldCheck, tone: 'bg-success-bg text-icon-success' },
  lateCancellationCleared: { icon: ShieldCheck, tone: 'bg-success-bg text-icon-success' },
  disputed: { icon: Flag, tone: 'bg-warning-bg text-icon-warning' },
  disputeResolved: { icon: Scale, tone: 'bg-brand-soft text-icon-brand' },
};

/** Everything that happened to the session, oldest first, as candidates and StudiPod did it. */
export function TimelineCard({
  timeline,
  index,
}: {
  timeline: ReadonlyArray<TimelineEntry>;
  index: number;
}) {
  const ordered = [...timeline].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return (
    <SettingsCard index={index} title="Timeline" subtitle="Oldest first. Times are UTC.">
      {ordered.length === 0 ? (
        <p className="text-body-sm text-fg-secondary">Nothing has happened yet.</p>
      ) : (
        <ol className="flex flex-col">
          {ordered.map((entry, position) => {
            const style = KIND_STYLE[entry.kind];
            const Icon = style.icon;
            const isLast = position === ordered.length - 1;
            return (
              <li key={`${entry.kind}:${entry.at}:${position}`} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <span
                    className={cn(
                      'grid size-8 shrink-0 place-items-center rounded-full',
                      style.tone,
                    )}
                  >
                    <Icon aria-hidden className="size-4" />
                  </span>
                  {!isLast ? <span aria-hidden className="w-px flex-1 bg-line" /> : null}
                </div>
                <div className={cn('flex min-w-0 flex-1 flex-col gap-1', !isLast && 'pb-5')}>
                  <p className="pt-1.5 text-body-sm font-medium text-fg">
                    {timelineText(entry)}
                    {entry.actor.type === 'admin' ? (
                      <Badge tone="brand" className="ml-2 align-middle">
                        Admin
                      </Badge>
                    ) : null}
                  </p>
                  <p className="text-caption text-fg-secondary">{formatDateTime(entry.at)}</p>
                  {entry.note ? (
                    <p className="mt-1 rounded-lg bg-canvas px-3 py-2 text-body-sm break-words whitespace-pre-line text-fg">
                      {entry.note}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </SettingsCard>
  );
}

const OUTCOMES: Record<
  AdminSessionDetail['reschedules'][number]['outcome'],
  { label: string; tone: BadgeTone }
> = {
  accepted: { label: 'Accepted', tone: 'success' },
  declined: { label: 'Declined, old time kept', tone: 'neutral' },
  pending: { label: 'Waiting for an answer', tone: 'warning' },
};

/** "7:00 PM" from "7:00 PM to 8:00 PM". */
const startOf = (time: string) => time.split(' to ')[0] ?? time;

/** Every new time someone suggested, and what happened to it. */
export function ReschedulesCard({
  reschedules,
  index,
}: {
  reschedules: AdminSessionDetail['reschedules'];
  index: number;
}) {
  return (
    <SettingsCard
      index={index}
      title="New times suggested"
      subtitle="The old time stays booked until everyone accepts the new one."
    >
      <ul className="flex flex-col divide-y divide-line">
        {reschedules.map((item) => {
          const from = formatSlot(item.fromStartsAt, item.fromStartsAt);
          const to = formatSlot(item.toStartsAt, item.toStartsAt);
          const outcome = OUTCOMES[item.outcome];
          return (
            <li
              key={`${item.at}:${item.toStartsAt}`}
              className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="text-body-sm font-medium text-fg">
                  {to.day}, {startOf(to.time)}
                </p>
                <p className="text-caption text-fg-secondary">
                  Instead of {from.day}, {startOf(from.time)}. Suggested by{' '}
                  {item.proposedBy.fullName} on {formatDateTime(item.at)}.
                </p>
              </div>
              <Badge tone={outcome.tone} showDot className="self-start sm:self-auto">
                {outcome.label}
              </Badge>
            </li>
          );
        })}
      </ul>
    </SettingsCard>
  );
}
