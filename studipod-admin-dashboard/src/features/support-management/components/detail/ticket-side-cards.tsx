'use client';

import {
  ArrowRightLeft,
  CheckCircle2,
  Flag,
  Lock,
  MessageSquare,
  RotateCcw,
  Tag,
  UserMinus,
  UserPlus,
  XCircle,
  Inbox,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { Facts } from '@/features/user-management/components/profile/profile-ui';
import { cn } from '@/lib/utils';

import type { HistoryKind, TicketDetail } from '../../api/contract';
import {
  CANDIDATE_STATUS_LABELS,
  CANDIDATE_STATUS_TONES,
  NOT_SET,
  formatDateTime,
  formatDay,
  historyText,
  plural,
} from '../../lib/format';
import { PersonAvatar, SettingsCard, TEXT_LINK, userHref } from '../support-ui';

/** Who sent the ticket, linking to their profile in Users. */
export function CandidateCard({ ticket, index }: { ticket: TicketDetail; index: number }) {
  const { candidate } = ticket;
  return (
    <SettingsCard index={index} title="Candidate">
      <div className="flex items-center gap-3">
        <PersonAvatar name={candidate.name} photoUrl={candidate.photoUrl} size="lg" />
        <div className="flex min-w-0 flex-col">
          <Link
            href={userHref(candidate.id)}
            className={cn(TEXT_LINK, 'truncate font-semibold text-fg')}
          >
            {candidate.name}
          </Link>
          <span className="truncate text-caption text-fg-secondary">{candidate.email}</span>
        </div>
      </div>
      <Facts
        rows={[
          { label: 'User ID', value: candidate.reference },
          {
            label: 'Account',
            value: (
              <Badge tone={CANDIDATE_STATUS_TONES[candidate.status]} showDot>
                {CANDIDATE_STATUS_LABELS[candidate.status]}
              </Badge>
            ),
          },
          { label: 'Joined', value: formatDay(candidate.joinedAt) },
          { label: 'Tickets', value: plural(candidate.ticketCount, 'ticket') },
        ]}
      />
      <Link
        href={userHref(candidate.id)}
        className={cn(TEXT_LINK, 'text-body-sm font-medium text-link')}
      >
        Open their profile
      </Link>
    </SettingsCard>
  );
}

function firstResponse(ticket: TicketDetail): string {
  if (ticket.firstRespondedAt) return formatDateTime(ticket.firstRespondedAt);
  if (ticket.replyDueAt) return `Due ${formatDateTime(ticket.replyDueAt)}`;
  return 'No reply yet';
}

/** Where the ticket came from and its key times. */
export function DetailsCard({ ticket, index }: { ticket: TicketDetail; index: number }) {
  return (
    <SettingsCard index={index} title="Details">
      <Facts
        rows={[
          { label: 'Reference', value: ticket.reference },
          { label: 'Related session', value: ticket.relatedSession ?? NOT_SET },
          { label: 'Device', value: ticket.deviceDetails ?? NOT_SET },
          { label: 'Created', value: formatDateTime(ticket.createdAt) },
          {
            label: 'First response',
            value: (
              <span className={cn(ticket.overdue && 'text-danger-fg')}>
                {firstResponse(ticket)}
              </span>
            ),
          },
          ...(ticket.resolvedAt
            ? [{ label: 'Resolved', value: formatDateTime(ticket.resolvedAt) }]
            : []),
          ...(ticket.closedAt ? [{ label: 'Closed', value: formatDateTime(ticket.closedAt) }] : []),
        ]}
      />
    </SettingsCard>
  );
}

const KIND_STYLE: Record<HistoryKind, { icon: LucideIcon; tone: string }> = {
  created: { icon: Inbox, tone: 'bg-brand-soft text-icon-brand' },
  assigned: { icon: UserPlus, tone: 'bg-brand-soft text-icon-brand' },
  unassigned: { icon: UserMinus, tone: 'bg-subtle text-icon-strong' },
  status: { icon: ArrowRightLeft, tone: 'bg-subtle text-icon-strong' },
  priority: { icon: Flag, tone: 'bg-warning-bg text-icon-warning' },
  topic: { icon: Tag, tone: 'bg-subtle text-icon-strong' },
  replied: { icon: MessageSquare, tone: 'bg-brand-soft text-icon-brand' },
  note: { icon: Lock, tone: 'bg-warning-bg text-icon-warning' },
  'candidate-replied': { icon: MessageSquare, tone: 'bg-subtle text-icon-strong' },
  reopened: { icon: RotateCcw, tone: 'bg-warning-bg text-icon-warning' },
  'closed-by-candidate': { icon: XCircle, tone: 'bg-subtle text-icon-strong' },
};

/** Everything that happened to the ticket, newest first. */
export function HistoryCard({ ticket, index }: { ticket: TicketDetail; index: number }) {
  const entries = ticket.history;
  return (
    <SettingsCard index={index} title="History" subtitle="Newest first.">
      {entries.length === 0 ? (
        <p className="text-body-sm text-fg-secondary">Nothing has happened yet.</p>
      ) : (
        <ol className="flex flex-col">
          {entries.map((entry, position) => {
            const style =
              entry.kind === 'status' && entry.to === 'resolved'
                ? { icon: CheckCircle2, tone: 'bg-success-bg text-icon-success' }
                : KIND_STYLE[entry.kind];
            const Icon = style.icon;
            const isLast = position === entries.length - 1;
            return (
              <li key={entry.id} className="flex gap-3">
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
                  <p className="pt-1.5 text-body-sm font-medium text-fg">{historyText(entry)}</p>
                  <p className="text-caption text-fg-secondary">
                    {formatDateTime(entry.createdAt)}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </SettingsCard>
  );
}
